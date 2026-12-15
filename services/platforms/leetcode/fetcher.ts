export async function fetchLeetCodeStats(username: string) {
  const query = `
    query getUserProfile($username: String!) {
      matchedUser(username: $username) {
        username
        submitStats: submitStatsGlobal {
          acSubmissionNum {
            difficulty
            count
            submissions
          }
         

        }
        profile {
          ranking
          reputation
          starRating
        }
        submissionCalendar
        tagProblemCounts {
          fundamental {
            tagName
            tagSlug
            problemsSolved
          }
          intermediate {
            tagName
            tagSlug
            problemsSolved
          }
          advanced {
            tagName
            tagSlug
            problemsSolved
          }
        }
      }
      userContestRanking(username: $username) {
        rating
        globalRanking
      }
      recentAcSubmissionList(username: $username, limit: 20) {
        title
        titleSlug
        timestamp
      
      }
      
        
    }
  `;

  const maxAttempts = 2;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      const res = await fetch('https://leetcode.com/graphql', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Origin': 'https://leetcode.com',
          'Referer': 'https://leetcode.com',
          'User-Agent':
            'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
        },
        body: JSON.stringify({
          query,
          variables: { username },
        }),
        cache: 'no-store',
        signal: AbortSignal.timeout(10000),
      });

      if (!res.ok) {
        console.warn(
          `[LeetCode] HTTP ${res.status} for handle="${username}" (attempt ${attempt}/${maxAttempts})`
        );
        if ((res.status === 429 || res.status >= 500) && attempt < maxAttempts) {
          await new Promise((r) => setTimeout(r, 1200));
          continue;
        }
        return null;
      }

      const data = await res.json();
      if (Array.isArray(data?.errors) && data.errors.length > 0) {
        console.warn(
          `[LeetCode] GraphQL errors for handle="${username}":`,
          data.errors.map((e: { message?: string }) => e.message).join('; ')
        );
      }

      if (!data?.data?.matchedUser) {
        console.warn(`[LeetCode] matchedUser is null for handle="${username}"`);
        return null;
      }

      return data.data;
    } catch (error) {
      console.error(
        `Error fetching LeetCode stats for "${username}" (attempt ${attempt}/${maxAttempts}):`,
        error
      );
      if (attempt < maxAttempts) {
        await new Promise((r) => setTimeout(r, 1200));
        continue;
      }
      return null;
    }
  }

  return null;
}
