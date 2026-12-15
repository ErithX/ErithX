export interface GithubRepoItem {
  name: string;
  stargazers_count?: number;
  language?: string | null;
  updated_at?: string;
  pushedAt?: string;
  description?: string;
}

export interface GithubEventItem {
  type?: string;
  repoName?: string;
  repo?: { name?: string };
  createdAt?: string;
  created_at?: string;
}

export interface GithubFetchResult {
  user: {
    login?: string;
    name?: string | null;
    avatar_url?: string;
    followers?: number;
    public_repos?: number;
  };
  repos: GithubRepoItem[];
  recentEvents: GithubEventItem[];
  graphqlStats?: {
    totalContributionsLastYear?: number;
    [key: string]: unknown;
  };
}

interface GithubGraphqlRepoNode {
  name: string;
  stargazerCount: number;
  primaryLanguage?: { name: string } | null;
  pushedAt: string;
}

interface GithubGraphqlDay {
  contributionCount: number;
  date: string;
}

interface GithubGraphqlWeek {
  contributionDays: GithubGraphqlDay[];
}

export async function fetchGithubStats(username: string): Promise<GithubFetchResult | null> {
  try {
    const token = process.env.GITHUB_API_TOKEN;

    if (!token) {
      const headers: Record<string, string> = {
        Accept: 'application/vnd.github.v3+json',
        'User-Agent': 'DSA-Quest-App',
      };

      const [userRes, reposRes, eventsRes] = await Promise.all([
        fetch(`https://api.github.com/users/${username}`, { headers }),
        fetch(`https://api.github.com/users/${username}/repos?sort=updated&per_page=10`, { headers }),
        fetch(`https://api.github.com/users/${username}/events/public?per_page=100`, { headers }),
      ]);

      if (!userRes.ok) return null;

      const user = await userRes.json();
      const repos = reposRes.ok ? ((await reposRes.json()) as GithubRepoItem[]) : [];
      const events = eventsRes.ok ? ((await eventsRes.json()) as GithubEventItem[]) : [];

      const recentEvents: GithubEventItem[] = Array.isArray(events)
        ? events
            .filter((e) => e.type === 'PushEvent' || e.type === 'PullRequestEvent')
            .map((e) => ({
              type: e.type,
              repoName: e.repo?.name || '',
              createdAt: e.created_at,
            }))
        : [];

      return { user, repos, recentEvents };
    }

    const headers = {
      'Content-Type': 'application/json',
      Authorization: `bearer ${token}`,
      'User-Agent': 'DSA-Quest-App',
    };

    const query = `
      query($username: String!, $from: DateTime!, $to: DateTime!) {
        user(login: $username) {
          login
          name
          avatarUrl
          followers { totalCount }
          repositories(privacy: PUBLIC, orderBy: {field: PUSHED_AT, direction: DESC}, first: 10) {
            totalCount
            nodes {
              name
              stargazerCount
              primaryLanguage { name }
              pushedAt
            }
          }
          contributionsCollection(from: $from, to: $to) {
            totalCommitContributions
            totalPullRequestContributions
            totalIssueContributions
            restrictedContributionsCount
            contributionCalendar {
              totalContributions
              weeks {
                contributionDays {
                  contributionCount
                  date
                }
              }
            }
          }
          fullYearContributions: contributionsCollection {
            contributionCalendar {
              totalContributions
            }
          }
        }
      }
    `;

    const toDate = new Date();
    const fromDate = new Date();
    fromDate.setDate(toDate.getDate() - 7);

    const res = await fetch('https://api.github.com/graphql', {
      method: 'POST',
      headers,
      body: JSON.stringify({
        query,
        variables: {
          username,
          from: fromDate.toISOString(),
          to: toDate.toISOString(),
        },
      }),
    });

    if (!res.ok) return null;
    const data = await res.json();
    if (!data?.data?.user) return null;

    const userNode = data.data.user;
    const user = {
      login: userNode.login as string,
      name: userNode.name as string | null,
      avatar_url: userNode.avatarUrl as string,
      followers: (userNode.followers?.totalCount as number) || 0,
      public_repos: (userNode.repositories?.totalCount as number) || 0,
    };

    const repos: GithubRepoItem[] = (userNode.repositories?.nodes || []).map(
      (r: GithubGraphqlRepoNode) => ({
        name: r.name,
        stargazers_count: r.stargazerCount,
        language: r.primaryLanguage ? r.primaryLanguage.name : null,
        updated_at: r.pushedAt,
      })
    );

    const recentEvents: GithubEventItem[] = [];
    const calendar = userNode.contributionsCollection?.contributionCalendar as
      | { weeks?: GithubGraphqlWeek[] }
      | undefined;

    calendar?.weeks?.forEach((week) => {
      week.contributionDays.forEach((day) => {
        for (let i = 0; i < day.contributionCount; i++) {
          recentEvents.push({
            type: 'PushEvent',
            repoName: 'graphql-contribution',
            createdAt: `${day.date}T12:00:00Z`,
          });
        }
      });
    });

    const graphqlStats = userNode.contributionsCollection;
    graphqlStats.totalContributionsLastYear =
      userNode.fullYearContributions?.contributionCalendar?.totalContributions || 0;

    return {
      user,
      repos,
      recentEvents,
      graphqlStats,
    };
  } catch (error) {
    console.error('Error fetching GitHub stats:', error);
    return null;
  }
}
