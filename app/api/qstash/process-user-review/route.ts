import { NextResponse } from 'next/server';
import { verifySignatureAppRouter } from '@upstash/qstash/nextjs';
import connectToDatabase from '@/app/lib/mongodb';
import { UserCoderProfile } from '@/models/UserCoderProfile';
import { User } from '@/models/User';
import { SystemLog } from '@/models/SystemLog';
import AIReview from '@/models/AIReview';
import { generateAIContext } from '@/services/core/dataFilter';
import { generateWeeklyReview } from '@/services/ai/reviewerRouter';
import { getLatestUserReview, saveAIReview } from '@/services/ai/reviewStorage';
import { sendWeeklyReviewEmail } from '@/app/lib/email/emailService';
import { calculateCycleKey } from '@/app/lib/algorithms/cycleAnchor';
import { syncUserPlatformSnapshots } from '@/services/platforms/syncPlatforms';

export const maxDuration = 60; // 60s max execution time per user for serverless
export const dynamic = 'force-dynamic';

export async function processUserReviewHandler(request: Request) {
  try {
    const body = await request.json();
    const userId = body.userId;
    const cycleKey = body.cycleKey || calculateCycleKey();

    if (!userId) {
      return NextResponse.json({ error: 'Missing userId in payload' }, { status: 400 });
    }

    await connectToDatabase();

    
    // PHASE GUARD: Idempotency & Duplicate Prevention

    const existingReview = await AIReview.findOne({ user_id: userId, cycle_key: cycleKey });

    if (existingReview) {
      // Branch A: Review was generated AND email was already delivered.
      if (existingReview.email_sent) {
        return NextResponse.json({ 
          success: true, 
          message: `Review already generated and email already delivered for user ${userId} in cycle ${cycleKey}. Skipping.`,
          status: 'already_completed',
          cycleKey
        });
      }

      // Branch B: Review was generated earlier, but email failed/timed out.
      // SKIP scraping and SKIP Gemini LLM call! Only recover email delivery.
      console.log(`[Worker] Review exists for ${userId} in cycle ${cycleKey} but email not sent. Recovering email delivery...`);

      const userSettings = await User.findOne({ supabaseId: userId }).lean();
      const profile = await UserCoderProfile.findOne({ userId });
      const targetEmail = userSettings?.email || profile?.userEmail;
      const targetName = userSettings?.name?.split(' ')[0] || 'Developer';

      let emailStatus = 'Not attempted';
      if (targetEmail && existingReview?._id) {
        // ATOMIC CLAIM: Only the first worker to transition email_sent false -> true gets send rights
        const lockAcquired = await AIReview.findOneAndUpdate(
          { _id: existingReview._id, email_sent: false },
          { $set: { email_sent: true, email_sent_at: new Date() } },
          { new: true }
        );

        if (lockAcquired) {
          const res = await sendWeeklyReviewEmail(targetEmail, targetName, existingReview.generated_text);
          if (!res.success && !res.skipped) {
            await AIReview.updateOne({ _id: existingReview._id }, { $set: { email_sent: false } });
            emailStatus = 'Failed to send (rolled back)';
          } else {
            emailStatus = res.skipped ? 'Skipped by service' : 'Sent successfully';
          }
        } else {
          console.log(`[Worker] Existing review ${existingReview._id} email already claimed by concurrent worker. Dropping duplicate send.`);
          emailStatus = 'Skipped (already claimed by concurrent worker)';
        }
      } else {
        emailStatus = 'Missing target email';
      }

      return NextResponse.json({
        success: true,
        message: `Recovered email delivery for user ${userId} in cycle ${cycleKey}.`,
        email_status: emailStatus,
        cycleKey
      });
    }

    // ----------------------------------------------------------------------
    // NORMAL WORKER PIPELINE (Review does not exist yet)
    // ----------------------------------------------------------------------

    // 1. Fetch user profile and settings
    const profile = await UserCoderProfile.findOne({ userId });
    const userSettings = await User.findOne({ supabaseId: userId }).lean();
    
    if (!profile) {
      return NextResponse.json({ error: 'Coder profile not found' }, { status: 404 });
    }

    const mentorPrefs = userSettings?.mentorPrefs || {};
    
    // 2. Fetch and persist live stats concurrently via isolated platform modules
    const { leetcodeFetchFailed } = await syncUserPlatformSnapshots(userId, profile.platforms, {
      cycleKey,
      includeCodeChef: true,
      logPrefix: '[Worker]',
    });

    // 3. AI Generation Phase
    
    // A. Load previous review memory (to evaluate previous goals & active roy_factor)
    const previousReview = await getLatestUserReview(userId);
    const currentRoyFactor = previousReview?.roy_factor || 0;
    const previousTargets = previousReview?.targets_set || '';

    // B. Generate deterministic filtered delta context from platform snapshots
    const userAdminNote = body.adminNote || profile?.pendingAdminNote;
    let finalAdminNote = userAdminNote;
    if (!finalAdminNote && !previousReview) {
      finalAdminNote = "First Review / Baseline Diagnostic: This user recently connected their profile. Welcome them warmly to ErithX. Do NOT criticize them for 0 delta or inactivity this week since tracking just began. Instead, evaluate their lifetime stats (total solved, rating, easy/medium/hard ratio) and prescribe their first weekly targets.";
    }

    const filteredPayload = await generateAIContext({
      id: userId,
      is_pro: userSettings?.isPro || false,
      roy_factor: currentRoyFactor,
      previous_recommendation: previousTargets,
      career_target: mentorPrefs.goal,
      user_focus: mentorPrefs.focus,
      strictness: mentorPrefs.strictness,
      admin_note: finalAdminNote,
      isBaselineReview: !previousReview,
      leetcodeFetchFailed
    });

    // C. Call LLM Reasoning Engine (Gemini/Llama)
    const llmResponse = await generateWeeklyReview(filteredPayload);

    // D. Save new review document with cycle_key & compound unique index protection
    let savedReview;
    try {
      savedReview = await saveAIReview({
        userId,
        cycleKey,
        reviewText: llmResponse.review_text,
        hiddenSummary: llmResponse.hidden_summary,
        targetsSet: llmResponse.targets_set,
        previousTargets: previousTargets || undefined,
        royFactor: llmResponse.roy_factor,
        modelUsed: llmResponse.model_used,
        promptTokensUsed: llmResponse.prompt_tokens,
        statsSnapshot: filteredPayload,
        adminNote: finalAdminNote
      });
    } catch (saveErr: unknown) {
      const mongoCode =
        typeof saveErr === 'object' && saveErr !== null && 'code' in saveErr
          ? (saveErr as { code?: number }).code
          : undefined;
      // If MongoDB returns duplicate key error (code 11000), another worker just created it
      if (mongoCode === 11000) {
        console.warn(`[Worker] Duplicate key (11000) caught for user ${userId} in cycle ${cycleKey}. Recovering saved review.`);
        savedReview = await AIReview.findOne({ user_id: userId, cycle_key: cycleKey });
      } else {
        throw saveErr;
      }
    }

    // Clear consumed pendingAdminNote
    if (profile?.pendingAdminNote) {
      await UserCoderProfile.updateOne({ userId }, { $set: { pendingAdminNote: '' } });
    }

    // 4. Trigger Email (Guarded by Atomic Compare-and-Swap State Transition)
    let emailStatus = "Not attempted";
    const targetEmail = userSettings?.email || profile.userEmail;
    const targetName = userSettings?.name?.split(' ')[0] || 'Developer';

    if (targetEmail && savedReview?._id) {
      // ATOMIC CLAIM: Only the single worker that transitions email_sent false -> true is authorized to send
      const lockAcquired = await AIReview.findOneAndUpdate(
        { _id: savedReview._id, email_sent: false },
        { $set: { email_sent: true, email_sent_at: new Date() } },
        { new: true }
      );

      if (lockAcquired) {
        const textToSend = savedReview.generated_text || llmResponse.review_text;
        const res = await sendWeeklyReviewEmail(targetEmail, targetName, textToSend);
        if (!res.success && !res.skipped) {
          await AIReview.updateOne({ _id: savedReview._id }, { $set: { email_sent: false } });
          emailStatus = "Failed to send (rolled back)";
        } else {
          emailStatus = res.skipped ? "Skipped by service" : "Sent successfully";
        }
      } else {
        console.log(`[Worker] Review ${savedReview._id} email already claimed by concurrent worker. Dropping duplicate send.`);
        emailStatus = "Skipped (already claimed by concurrent worker)";
      }
    } else {
      console.warn(`No target email found for userId: ${userId}`);
      emailStatus = "Missing target email";
    }

    return NextResponse.json({ 
      success: true, 
      cycleKey,
      message: `Processed ${userId} successfully.`,
      email_status: emailStatus 
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Internal error';
    console.error(`Error processing QStash webhook:`, message);
    
    await SystemLog.create({
      level: 'error',
      source: 'qstash-worker-reviews',
      message: `Failed to process user review in worker`,
      meta: { error: message }
    });

    // We return a 500 so QStash knows the job failed and schedules a retry
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

// verifySignatureAppRouter checks the Upstash-Signature header 
// to ensure only QStash can call this endpoint
export const POST = (process.env.NODE_ENV === 'development' || process.env.NODE_ENV === 'test') 
  ? processUserReviewHandler 
  : verifySignatureAppRouter(processUserReviewHandler);
