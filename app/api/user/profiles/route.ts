import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/app/lib/supabase/server';
import connectToDatabase from '@/app/lib/mongodb';
import {
  UserCoderProfile,
  type IUserCoderProfile,
} from '@/models/UserCoderProfile';
import {
  mergeMissingPlatformsFromSupabase,
  type SupportedCodingPlatform,
} from '@/app/lib/coderProfileSync';

function getErrorMessage(error: unknown): string {
  return error instanceof Error ? error.message : 'Internal server error';
}

export async function GET() {
  try {
    const supabase = await createClient();
    const { data: { user }, error: authError } = await supabase.auth.getUser();

    if (authError || !user) {
      return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
    }

    await connectToDatabase();

    let profile = await UserCoderProfile.findOne({
      userId: user.id,
    }).lean<IUserCoderProfile | null>();

    const hasMissingPlatform =
      !profile ||
      !profile.platforms?.leetcode?.handle ||
      !profile.platforms?.codeforces?.handle ||
      !profile.platforms?.github?.handle;

    if (hasMissingPlatform) {
      const { data: spProfile } = await supabase
        .from('user_profiles')
        .select('leetcode_url, codeforces_url, github_username')
        .eq('id', user.id)
        .single();

      const { updates, mergedPlatforms, changed } = mergeMissingPlatformsFromSupabase(
        profile?.platforms,
        spProfile
      );

      if (!profile) {
        const created = await UserCoderProfile.create({
          userId: user.id,
          userEmail: user.email,
          platforms: mergedPlatforms,
        });
        profile = created.toObject() as IUserCoderProfile;
      } else if (changed) {
        profile = await UserCoderProfile.findOneAndUpdate(
          { userId: user.id },
          {
            $set: {
              ...updates,
              userEmail: profile.userEmail || user.email,
              updatedAt: new Date(),
            },
          },
          { returnDocument: 'after' }
        ).lean<IUserCoderProfile | null>();
      }
    }

    return NextResponse.json({
      success: true,
      platforms: profile?.platforms || {},
      otherUrls: profile?.otherUrls || [],
      lastSnapshotAt: profile?.lastSnapshotAt
    });

  } catch (error: unknown) {
    console.error('Error fetching linked coder profiles:', error);
    return NextResponse.json({ success: false, error: getErrorMessage(error) }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const supabase = await createClient();
    const { data: { user }, error: authError } = await supabase.auth.getUser();

    if (authError || !user) {
      return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
    }

    const body = await req.json();
    const { platforms, otherUrls } = body;

    if (!platforms && !otherUrls) {
      return NextResponse.json({ success: false, error: 'Invalid payload' }, { status: 400 });
    }

    await connectToDatabase();

    const updateData: Record<string, unknown> = {
      userEmail: user.email,
      updatedAt: new Date()
    };

    if (platforms) {
      if (platforms.leetcode !== undefined) {
        updateData['platforms.leetcode'] = platforms.leetcode;
      }
      if (platforms.github !== undefined) {
        updateData['platforms.github'] = platforms.github;
      }
      if (platforms.codeforces !== undefined) {
        updateData['platforms.codeforces'] = platforms.codeforces;
      }
    }
    
    if (otherUrls !== undefined && Array.isArray(otherUrls)) {
      updateData.otherUrls = otherUrls;
    }

    const updatedProfile = await UserCoderProfile.findOneAndUpdate(
      { userId: user.id },
      { $set: updateData },
      { upsert: true, new: true, setDefaultsOnInsert: true }
    );

    // Sync URLs to Supabase user_profiles as well
    if (platforms) {
      const supabaseUpdates: Record<string, string | null> = {};
      if (platforms.leetcode !== undefined) {
        supabaseUpdates.leetcode_url = platforms.leetcode?.url || null;
      }
      if (platforms.codeforces !== undefined) {
        supabaseUpdates.codeforces_url = platforms.codeforces?.url || null;
      }
      if (platforms.github !== undefined) {
        supabaseUpdates.github_username = platforms.github?.handle || null;
      }

      if (Object.keys(supabaseUpdates).length > 0) {
        await supabase
          .from('user_profiles')
          .update(supabaseUpdates)
          .eq('id', user.id);
      }
    }

    return NextResponse.json({
      success: true,
      platforms: updatedProfile.platforms,
      otherUrls: updatedProfile.otherUrls
    });

  } catch (error: unknown) {
    console.error('Error saving linked coder profiles:', error);
    return NextResponse.json({ success: false, error: getErrorMessage(error) }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const supabase = await createClient();
    const { data: { user }, error: authError } = await supabase.auth.getUser();

    if (authError || !user) {
      return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
    }

    const { searchParams } = new URL(req.url);
    const platform = searchParams.get('platform');

    if (!platform || !['leetcode', 'github', 'codeforces'].includes(platform)) {
      return NextResponse.json({ success: false, error: 'Valid platform query parameter required' }, { status: 400 });
    }

    await connectToDatabase();

    await UserCoderProfile.updateOne(
      { userId: user.id },
      { $unset: { [`platforms.${platform}`]: "" } }
    );

    const supabaseColumnMap: Record<SupportedCodingPlatform, string> = {
      leetcode: 'leetcode_url',
      codeforces: 'codeforces_url',
      github: 'github_username',
    };
    await supabase
      .from('user_profiles')
      .update({ [supabaseColumnMap[platform as SupportedCodingPlatform]]: null })
      .eq('id', user.id);

    return NextResponse.json({
      success: true,
      message: `${platform} unlinked successfully.`
    });

  } catch (error: unknown) {
    console.error('Error unlinking platform:', error);
    return NextResponse.json({ success: false, error: getErrorMessage(error) }, { status: 500 });
  }
}
