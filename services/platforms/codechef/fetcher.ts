export interface CodeChefFetchResult {
  handle: string;
  rating: number;
  stars: string;
}

// Basic CodeChef Web Scraper (since CodeChef doesn't provide a public API)
export async function fetchCodeChefStats(handle: string): Promise<CodeChefFetchResult | null> {
  try {
    const res = await fetch(`https://www.codechef.com/users/${handle}`, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
      },
    });

    if (!res.ok) return null;
    const html = await res.text();

    const ratingMatch = html.match(/<div class="rating-number">(\d+)<\/div>/);
    const starMatch = html.match(/<span class="rating" style="[^"]*">(.*?)<\/span>/);

    return {
      handle,
      rating: ratingMatch ? parseInt(ratingMatch[1], 10) : 0,
      stars: starMatch ? starMatch[1] : '1★',
    };
  } catch (error) {
    console.error('Error fetching CodeChef stats:', error);
    return null;
  }
}
