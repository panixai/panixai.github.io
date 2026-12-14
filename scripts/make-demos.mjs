// Builds data/demos.json (committed) from data/demos.raw.json (git-ignored, from fetch-demos.mjs).
// Each demo = the real input of a successful run + the first rows it returned + what people use it for.
import fs from 'node:fs';

const raw = JSON.parse(fs.readFileSync('data/demos.raw.json', 'utf8'));
const num = v => v == null ? '' : Number(v).toLocaleString('en-US');
const short = v => { v = Number(v); return v >= 1e9 ? (v / 1e9).toFixed(1).replace(/\.0$/, '') + 'B' : v >= 1e6 ? (v / 1e6).toFixed(1).replace(/\.0$/, '') + 'M' : v >= 1e3 ? (v / 1e3).toFixed(1).replace(/\.0$/, '') + 'K' : String(v); };
const money = (v, cur = 'USD') => v == null ? '' : new Intl.NumberFormat('en-US', { style: 'currency', currency: cur, maximumFractionDigits: v >= 100 ? 0 : 2 }).format(v);
const ago = iso => { const d = (Date.parse('2026-11-17T00:00:00Z') - Date.parse(iso)) / 864e5; return d < 1 ? 'today' : d < 2 ? '1 day ago' : `${Math.round(d)} days ago`; };
const cut = (s, n = 46) => { s = String(s ?? '').replace(/\s+/g, ' ').trim(); return s.length > n ? s.slice(0, n - 1).trimEnd() + '…' : s; };
const dur = s => { s = Math.round(s); const h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), x = s % 60; return h ? `${h}:${String(m).padStart(2, '0')}:${String(x).padStart(2, '0')}` : `${m}:${String(x).padStart(2, '0')}`; };

// pick = which run; keep = input keys shown; filter = row filter; cols = [header, fn]
const C = {
  'google-news-scraper': { pick: 0, keep: ['searchQueries', 'timeframe', 'countries'], cols: [['title', r => cut(r.title, 52)], ['source', r => r.source], ['publishedAt', r => r.publishedAt?.slice(11, 16) + ' UTC']],
    use: ['Brand and competitor alerts', 'News feeds for AI agents and RAG', 'Market and PR monitoring'], flow: 'Every hour · only new articles · Slack' },
  'linkedin-jobs-scraper': { pick: 1, keep: ['searchTerms', 'locations', 'maxJobsPerSearch'], cols: [['title', r => cut(r.title, 34)], ['company', r => r.company], ['location', r => cut(r.location, 20)]],
    use: ['Job boards and job alerts', 'Hiring signals for sales leads', 'Salary and labor market research'], flow: 'Daily · only new jobs · Google Sheets' },
  'remote-jobs-scraper': { pick: 0, keep: ['keywords', 'applyFrom'], filter: r => r.type === 'job', cols: [['title', r => cut(r.title, 32)], ['company', r => cut(r.company || '', 18)], ['whoCanApply', r => r.worldwide ? 'Worldwide' : cut(r.location || '', 20)]],
    use: ['Jobs you can apply for from your country', 'Daily remote job alerts', 'Remote job board feeds'], flow: 'Daily · only new jobs · Telegram' },
  'ats-jobs-scraper': { pick: 0, keep: ['companies'], filter: r => r.rowType === 'job' && r.salaryAnnualMin, cols: [['title', r => cut(r.title, 32)], ['companyName', r => r.companyName], ['salary', r => r.salaryAnnualMin ? `${short(r.salaryAnnualMin)}–${short(r.salaryAnnualMax)}` : r.workplaceType || '']],
    use: ['Career-page job feeds', 'Track who is hiring for what', 'Recruiting and sourcing tools'], flow: 'Daily · only new jobs · webhook' },
  'linkedin-company-scraper': { pick: 0, keep: ['companies', 'includePosts'], cols: [['name', r => r.name], ['companySize', r => r.companySize?.replace(' employees', '')], ['followers', r => short(r.followers)]],
    use: ['Enrich CRM accounts', 'Lead scoring and ICP filters', 'Track company growth and posts'], flow: 'Weekly · track changes · CRM via Make' },
  'resume-cv-json-parser': { pick: 0, keep: ['documentUrls'], short: { documentUrls: ['sample-cv.pdf', 'sample-cv-two-column.pdf', 'sample-cv-scanned.pdf'] }, cols: [['file', r => r.source_url.split('/').pop()], ['candidate', r => ([...r.candidate_markdown.matchAll(/^#{1,3}\s+(.+)$/gm)].map(m => m[1].trim()).find(h => /[a-z]/.test(h)) || (r.candidate_markdown.match(/([a-z]+)\.([a-z]+)@/) || []).slice(1).map(w => w[0].toUpperCase() + w.slice(1)).join(' '))], ['status', r => r.status]],
    use: ['ATS imports from PDF CVs', 'AI candidate screening', 'Resume search and matching'], flow: 'New CV in Drive · parse · Airtable via n8n' },
  'facebook-ads-library-scraper': { pick: 1, keep: ['searchTerms', 'countries', 'activeStatus'], distinct: 'pageName', filter: r => !/cholesterol/i.test(r.pageName), cols: [['pageName', r => cut(r.pageName, 24)], ['mediaType', r => r.mediaType], ['daysRunning', r => `${r.daysRunning} days`]],
    use: ['Competitor ad research', 'Find long-running winning ads', 'New-ad alerts for brands'], flow: 'Daily · only new ads · Slack' },
  'google-ads-transparency-scraper': { pick: 2, keep: ['searchTerms', 'region'], cols: [['advertiserName', r => cut(r.advertiserName, 22)], ['format', r => r.format?.toLowerCase()], ['daysShown', r => `${num(r.daysShown)} days`]],
    use: ['See every Google ad a brand runs', 'Agency pitches and audits', 'Search, YouTube and Display research'], flow: 'Weekly · only new ads · Google Sheets' },
  'linkedin-ad-library-scraper': { pick: 0, keep: ['advertisers', 'dateRange'], cols: [['headline', r => cut(r.headline || r.bodyPreview, 34)], ['formatLabel', r => r.formatLabel?.replace(' Ad', '')], ['advertiserName', r => cut(r.advertiserName.split(' | ')[0], 20)]],
    use: ['B2B competitor ad research', 'Messaging and offer analysis', 'Track new campaigns'], flow: 'Weekly · only new ads · Notion via Make' },
  'tiktok-ads-scraper': { pick: 2, keep: ['searchTerms', 'mode'], cols: [['advertiserName', r => cut(r.advertiserName, 22)], ['country', r => r.countryName || r.country], ['uniqueReach', r => r.uniqueReach || '']],
    use: ['TikTok creative research', 'Find top ads by reach', 'Competitor launch tracking'], flow: 'Daily · only new ads · Slack' },
  'amazon-product-scraper': { pick: 0, keep: ['searchTerms', 'marketplace'], distinct: 'brand', cols: [['title', r => cut(r.title, 34)], ['price', r => money(r.price, r.currency)], ['rating', r => `${r.rating} · ${short(r.reviewsCount)}`]],
    use: ['Price and stock monitoring', 'Product and niche research', 'Best Sellers and BSR tracking'], flow: 'Daily · price changes · Google Sheets' },
  'amazon-arbitrage-finder': { pick: 0, keep: ['searchTerms', 'compareStores', 'fulfillment'], cols: [['title', r => cut(r.title, 28)], ['buy', r => `${money(r.bestBuyPrice)} ${r.bestBuyStore}`], ['profit', r => `${money(r.profit)} · ${r.verdict}`]],
    use: ['Online arbitrage sourcing', 'Profit, ROI and fee checks', 'Walmart and Target price gaps'], flow: 'Daily · Buy verdicts only · Telegram' },
  'walmart-scraper': { pick: 2, keep: ['searchTerms', 'maxResultsPerSearch'], cols: [['title', r => cut(r.title, 34)], ['price', r => money(r.price)], ['rating', r => `${r.rating} · ${short(r.reviewsCount)}`]],
    use: ['Price and rollback tracking', 'Seller and assortment research', 'Retail analytics dashboards'], flow: 'Daily · price changes · BigQuery' },
  'aliexpress-scraper': { pick: 2, keep: ['searchTerms', 'shipTo'], cols: [['title', r => cut(r.title, 34)], ['price', r => money(r.price)], ['soldCount', r => `${num(r.soldCount)} sold`]],
    use: ['Dropshipping product research', 'Supplier price checks', 'Trend and best-seller tracking'], flow: 'Weekly · new products · Shopify via Make' },
  'youtube-scraper': { pick: 1, keep: ['searchTerms', 'maxResults'], filter: r => r.type === 'video', cols: [['title', r => cut(r.title, 34)], ['channelName', r => r.channelName], ['views', r => short(r.viewCount)]],
    use: ['Content and topic research', 'Influencer discovery', 'Channel analytics'], flow: 'Weekly · new videos · Google Sheets' },
  'youtube-comments-scraper': { pick: 1, keep: ['startUrls', 'sortBy', 'maxComments'], filter: r => r.likeCount > 1000 && !/nudity/i.test(r.text), cols: [['text', r => cut(r.text, 44)], ['likes', r => short(r.likeCount)], ['replies', r => num(r.replyCount)]],
    use: ['Audience and sentiment analysis', 'Product feedback mining', 'AI summaries of comments'], flow: 'Daily · only new comments · OpenAI via n8n' },
  'tiktok-scraper': { pick: 1, keep: ['profiles', 'resultsPerProfile', 'includeTranscripts'], filter: r => r.type === 'video', cols: [['description', r => cut(r.description || r.text || r.caption, 34)], ['views', r => short(r.views ?? r.playCount ?? r.viewCount)], ['likes', r => short(r.likes ?? r.likeCount)]],
    use: ['Creator and trend research', 'Video transcripts for AI', 'Brand and campaign tracking'], flow: 'Daily · only new videos · Airtable' },
  'pinterest-scraper': { pick: 1, keep: ['searchQueries', 'searchType'], filter: r => r.type === 'pin' && r.title, cols: [['title', r => cut(r.title || r.description, 36)], ['domain', r => r.domain || ''], ['saves', r => num(r.saves ?? 0)]],
    use: ['Visual trend research', 'Find products and outbound links', 'Board and creator analysis'], flow: 'Weekly · new pins · Google Sheets' },
  'upwork-jobs-scraper': { pick: 0, keep: ['searchQueries', 'maxJobs', 'sortBy'], filter: r => r.type === 'job', cols: [['title', r => cut(r.title, 34)], ['hiringScore', r => `${r.hiringScore} · ${r.hiringScoreLabel}`], ['applicants', r => `${r.applicants} proposal${r.applicants === 1 ? "" : "s"}`]],
    use: ['Instant job alerts for freelancers', 'Agency lead pipelines', 'Auto-proposal drafts with AI agents'], flow: 'Every 15 min · only new jobs · Discord' },
  'espn-sports-scraper': { pick: 0, keep: ['leagues', 'dateFrom', 'dateTo', 'gameStatus'], filter: r => r.type === 'game', cols: [['name', r => cut(r.name.replace(' at ', ' @ '), 38)], ['scoreLine', r => r.scoreLine], ['winner', r => cut(r.winner, 22)]],
    use: ['Betting models with odds and box scores', 'Injury alerts for fantasy players', 'Daily recap newsletters and dashboards'], flow: 'Every morning · only new or changed rows · Slack' },
  'google-trends-api': { pick: 0, keep: ['keywords', 'geos', 'timeRange'], short: { timeRange: 'past_5_years' }, filter: r => r.type === 'trends', cols: [['keyword', r => cut(r.keyword, 22)], ['peakDate', r => r.peakDate], ['direction', r => r.direction]],
    use: ['Seasonal demand and keyword research', 'Trend dashboards and alerts', 'Live search data for AI agents'], flow: 'Call live over HTTP or MCP · or weekly batch · Sheets' },
  'company-registry-api': { pick: 1, keep: ['mode', 'companies'], filter: r => r.type === 'kyb', cols: [['company', r => cut(r.input.name || '', 24)], ['status', r => r.company.status], ['verdict', r => r.verdict]],
    use: ['Customer and supplier KYB checks', 'Parent company and officer lookup', 'Company data for AI agents'], flow: 'Call live over HTTP or MCP · or batch a list · CRM' },
  'reddit-scraper': { pick: 0, keep: ['subreddits', 'sort', 'timeFilter', 'maxItems'], filter: r => r.type === 'post', cols: [['title', r => cut(r.title, 34)], ['score', r => short(r.score)], ['comments', r => short(r.commentCount)]],
    use: ['Brand mention alerts and lead finding', 'Subreddit trend and market research', 'Threads and comments for AI agents'], flow: 'Hourly · only new posts · Slack' },
  'facebook-marketplace-scraper': { pick: 0, keep: ['searchQueries', 'location', 'minPrice', 'maxPrice', 'sortBy'], filter: r => r.type === 'listing', cols: [['title', r => cut(r.title, 30)], ['price', r => money(r.price)], ['belowUsual', r => r.belowMedianPercent + '%']],
    use: ['Reselling deals below the usual price', 'New-listing and price-drop alerts', 'Used-price research by city'], flow: 'Hourly · only new listings · Telegram' },
  'google-flights-scraper': { pick: 0, keep: ['origin', 'destination', 'departureDate', 'returnDate'], filter: r => r.type === 'flight', cols: [['airlines', r => cut((r.airlines || []).join(', '), 24)], ['price', r => money(r.price, r.currency)], ['stops', r => r.stops === 0 ? 'non-stop' : r.stops + ' stop']],
    use: ['Cheapest-day price calendars', 'Fare drop alerts for any trip', 'Live fares for AI agents and apps'], flow: 'Daily · only price drops · Slack' },
  'glassdoor-scraper': { pick: 0, keep: ['companies', 'maxReviewsPerCompany'], filter: r => r.type === 'review', cols: [['company', r => r.employerName], ['rating', r => '★'.repeat(r.rating)], ['title', r => cut(r.title || '', 34)]] },
  'trustpilot-reviews-api': { pick: 0, keep: ['companies', 'maxReviewsPerCompany'], filter: r => r.type === 'review', cols: [['company', r => r.companyName], ['rating', r => '★'.repeat(r.rating)], ['title', r => cut(r.title || '', 34)]] },
  'app-reviews-scraper': { pick: 0, keep: ['apps', 'ratings', 'dateFrom', 'maxReviewsPerApp'], filter: r => r.type === 'review', cols: [['store', r => r.store === 'app_store' ? 'App Store' : 'Google Play'], ['rating', r => '★'.repeat(r.rating)], ['text', r => cut(r.text, 34)]],
    use: ['Release feedback and complaint tracking', 'Competitor app research', 'New-review alerts to Slack or tickets'], flow: 'Every morning · only new reviews · Slack' },
  'vinted-scraper': { pick: 0, keep: ['searchQueries', 'countries', 'minBelowMedianPercent'], filter: r => r.type === 'listing', cols: [['title', r => cut(r.title, 32)], ['price', r => money(r.price, r.currency)], ['belowUsual', r => r.belowMedianPercent + '%']],
    use: ['Reselling deals below the usual price', 'New-listing and price-drop alerts', 'Price comparison across 28 countries'], flow: 'Every 30 min · only new listings · Telegram' },
  'etsy-scraper': { pick: 0, keep: ['searchQueries', 'maxItems'], filter: r => !!r.title, cols: [['title', r => cut(r.title, 34)], ['price', r => '$' + r.price], ['shopSales', r => short(r.shopSalesCount)]],
    use: ['Product research and price benchmarking', 'Keyword rank and ad-slot tracking', 'Competitor shop monitoring'], flow: 'Daily · rank and prices · Google Sheets' },
  'wellfound-scraper': { pick: 1, keep: ['roles', 'onlyNewJobs', 'maxItems'], distinct: 'companyName', filter: r => r.salaryCurrency === 'USD', cols: [['title', r => cut(r.title, 30)], ['company', r => cut(r.companyName, 16)], ['salary', r => r.salaryText]],
    use: ['Startup job alerts and job boards', 'Salary and equity benchmarks', 'Hiring signals for sales and recruiting'], flow: 'Daily · only new jobs · Google Sheets' },
  'fiverr-scraper': { pick: 0, keep: ['searchQueries', 'maxGigs', 'sellerLevels', 'minReviews'], filter: r => r.type === 'gig', cols: [['title', r => cut(r.title, 38)], ['from', r => '$' + r.priceFrom], ['rating', r => String(r.gigRating)]],
    use: ['Price your own gig', 'Free market report per search', 'Rank and new-gig alerts'], flow: 'Daily · new and changed gigs · Discord' },
  'telegram-scraper': { pick: 0, keep: ['channels', 'maxPostsPerChannel'], filter: r => r.type === 'post' && r.channel === 'WatcherGuru', cols: [['text', r => cut((r.text || '').replace(/^JUST IN:\s*/, ''), 38)], ['views', r => short(r.views)], ['reactions', r => short(r.reactionsTotal)]],
    use: ['Crypto and news feeds', 'Brand mentions across Telegram', 'Channel stats for ad buying'], flow: 'Hourly · only new posts · Slack' },
  'threads-scraper': { pick: 0, keep: ['profiles', 'searchQueries'], filter: r => r.type === 'post', cols: [['text', r => cut(r.text, 38)], ['username', r => '@' + r.username], ['likes', r => short(r.likes)]],
    use: ['Social listening', 'Creator and brand monitoring', 'Posts for AI analysis'], flow: 'Hourly · only new posts · Slack' },
  'youtube-transcript-scraper': { pick: 1, keep: ['playlistUrls', 'maxVideos'], filter: r => r.status === 'ok', cols: [['title', r => cut(r.title, 36)], ['duration', r => dur(r.durationSeconds)], ['words', r => num(r.wordCount)]],
    use: ['RAG and AI knowledge bases', 'Summaries and show notes', 'Search inside videos'], flow: 'New video · transcript · vector DB via n8n' },
  'video-transcript-scraper': { pick: 1, keep: ['urls'], filter: r => r.type === 'transcript', cols: [['title', r => cut(r.title, 32)], ['platform', r => r.platform], ['words', r => num(r.wordCount)]],
    use: ['Transcripts from any video link', 'Podcast to text and SRT', 'Content repurposing with AI'], flow: 'New episode (RSS) · transcript · Notion' },
  'instagram-reel-transcript': { pick: 1, keep: ['reels', 'language'], filter: r => r.type === 'reel', cols: [['ownerUsername', r => '@' + r.ownerUsername], ['hook', r => cut(r.hook || r.transcript, 32)], ['likes', r => short(r.likes)]],
    use: ['Reel scripts and hooks', 'Creator research', 'Captions and subtitles'], flow: 'New reels · transcript · Google Docs' },
  'airbnb-scraper': { pick: 1, keep: ['locationQueries', 'currency'], filter: r => r.type === 'listing', cols: [['name', r => cut(r.name, 32)], ['pricePerNight', r => money(r.pricePerNight)], ['rating', r => r.rating ? `${r.rating} · ${num(r.reviewsCount)}` : 'new']],
    use: ['Short-term rental pricing', 'Market and occupancy research', 'Competitor listing tracking'], flow: 'Weekly · prices · Looker Studio' },
  'booking-scraper': { pick: 0, keep: ['search', 'checkIn', 'nights', 'currency'], filter: r => r.type === 'hotel' && r.available, cols: [['name', r => cut(r.name, 30)], ['pricePerNight', r => money(r.pricePerNight, r.currency)], ['reviewScore', r => `${r.reviewScore} · ${r.stars ? r.stars + '★' : '–'}`]],
    use: ['Travel agency and trip-planner SaaS', 'Hotel rate shopping and revenue tools', 'Price-drop alerts for travellers'], flow: 'Daily · only changed prices · Google Sheets' },
  'flashscore-scraper': { pick: 0, keep: ['sports', 'days'], filter: r => r.scoreText, cols: [['match', r => `${r.homeTeam} – ${r.awayTeam}`], ['score', r => r.scoreText || '–'], ['status', r => r.statusDetail]],
    use: ['Live score apps and widgets', 'Betting and odds models', 'Fantasy and sports analytics'], flow: 'Every minute · only changed · webhook' },
};
// Actor without runs that return 3+ rows: a documented sample instead of a run
const STATIC = {
  // Task run v3QSlO7hL7AZGMIYx (competitor score comparison, 4 Barcelona hotels, 215 reviews)
  'hotel-reviews-monitor': { run: 'v3QSlO7hL7AZGMIYx', input: { hotels: ['Hotel Arts, Barcelona', 'W Barcelona'], sources: ['booking', 'agoda'], maxReviewsPerHotel: 30 }, cols: ['hotelName', 'score10', 'hotelReplied'],
    rows: [['Hotel Arts Barcelona', '10', 'no'], ['W Barcelona', '4', 'yes'], ['W Barcelona', '10', 'yes'], ['Hotel Casa Fuster', '6', 'no']],
    use: ['Unanswered review lists for hotels', 'Competitor score tracking', 'AI reply drafts'], flow: 'Daily \u00b7 only new reviews \u00b7 Slack' },
  // Task run 4mjBWhTo6WdOLYya6 (rate parity check, 2 hotels x 7 check-in dates, 14 price checks); the newest runs of this Actor are pricing and spending-limit tests
  'google-hotels-scraper': { run: '4mjBWhTo6WdOLYya6', input: { hotels: ['Hilton Paris Opera', 'Hotel Adlon Kempinski Berlin'], checkIn: '25 days', numberOfDates: 7, onlyParityIssues: true, parityThresholdPercent: 3 }, cols: ['hotelName', 'cheapestPrice', 'parityGap'],
    rows: [['Hotel Adlon Kempinski Berlin', '$256.03', '21.4%'], ['Hotel Adlon Kempinski Berlin', '$253.06', '22.44%'], ['Hilton Paris Opera', '$314.69', '5.71%'], ['Hilton Paris Opera', '$321.32', '3.53%']],
    use: ['Rate parity checks for hotels', 'Daily competitor rate shopping', 'Price-drop alerts and AI travel agents'], flow: 'Daily \u00b7 only parity issues \u00b7 Slack' },
  // Run WJoDRg7JxvKYzJ7AD (sale and in-stock products from 3 stores, 33 rows)
  'shopify-store-scraper': { run: 'WJoDRg7JxvKYzJ7AD', input: { stores: ['allbirds.com', 'gymshark.com', 'kith.com'], maxProductsPerStore: 12, onlyOnSale: true, onlyInStock: true }, cols: ['title', 'price', 'discountPercent'],
    rows: [['Gymshark Light Hold Shorts - Black', '$11.2', '60'], ['Gymshark Light Hold Leggings - Black', '$15.2', '60'], ['Women\u2019s Wool Cruiser - Port', '$84', '30'], ['Tom Wood Coin Pendant - Silver', '$92', '80']],
    use: ['Price-drop and restock alerts', 'Competitor price tracking for shops', 'Dropshipping research and AI shopping agents'], flow: 'Daily \u00b7 only new and changed \u00b7 Slack' },
  // Run 2XbdpJeIxaWnMY6UZ (task: jobs with a stated salary of 120,000 USD or more, 25 rows)
  'career-site-jobs-api': { run: '2XbdpJeIxaWnMY6UZ', input: { minSalary: 120000, salaryCurrency: 'USD', postedWithinHours: 168, maxResults: 25 }, cols: ['title', 'companyName', 'salaryText'],
    rows: [['Policy Design Lead, Health', 'Anthropic', '$285,000\u2014$330,000 USD'], ['Senior AI Infrastructure Engineer - EDA Infrastructure', 'NVIDIA', '187,500 USD \u2013 364,000 USD'], ['Machine Learning Engineer L3', 'Twilio', '$159,120-$198,000'], ['Head of Small Business & Startup Sales', 'Brex', '$343,520 to $429,400']],
    use: ['Niche job boards and job alerts', 'Hiring signals for sales and recruiting', 'AI recruiting agents'], flow: 'Daily \u00b7 only new jobs \u00b7 Slack' },
  'n8n-community-scraper': { run: 'Ueh6WCc4fofjbgkTX', input: { categories: ['questions'], solved: 'unsolved', maxReplies: 1, createdAfter: '7 days ago', maxTopics: 50 }, cols: ['title', 'author', 'views'],
    rows: [['N8n webhook works in test mode but doesn\u2019t trigger from my website', 'najamhassan', '38'], ['HTTP Request Node Help', 'Josue_Vazquez', '49'], ['Problem in node AI Agent', 'aprendiendon8n_wsant', '43'], ['FTP node fails with Class could not be found on n8n Cloud', 'Mats_Pauwels', '46']],
    use: ['Lead lists for n8n agencies', 'Support and docs research', 'Question datasets for AI'], flow: 'Weekly \u00b7 only new topics \u00b7 Slack' },
  'freelance-project-alerts': { run: '8RSjefVIvBB0v7Whm', input: { searchTerms: ['python'], maxAgeHours: 24, maxResults: 60 }, cols: ['title', 'source', 'budgetMaxUsd'],
    rows: [['Promote Coding Contest to Developers', 'freelancer', '$250'], ['Freelance Social Media Presenter / Content Creator', 'peopleperhour', '$194'], ['Development of a Modern and Responsive E-commerce Website', 'workana', '$500'], ['SAP EAM Functional Lead | S/4HANA', 'freelancermap', '-']],
    use: ['Daily project alerts for freelancers', 'Finding projects with few bids', 'Freelance demand research'], flow: 'Daily \u00b7 only new projects \u00b7 Slack' },
  'event-finder': { run: 'bFC5F8e40Oz0ghVDT', input: { searchTerms: ['AI'], locations: ['San Francisco, CA'], endDate: '30 days', maxResults: 60 }, cols: ['title', 'startLocal', 'venueName'],
    rows: [['SF AI Code & Coffee Sunday December 13!', '2026-12-13 14:00', 'Salesforce Park'], ['Coding without AI', '2026-12-13 16:00', 'Noisebridge'], ['Why you should found an AI safety startup', '2026-12-14 18:30', '501 Folsom St'], ['Agentic AI Hackathon 2.0 - SF', '2026-12-15 09:30', 'AWS Builder Loft']],
    use: ['Event calendars and local guides', 'Finding events for sponsors and recruiters', 'AI agents that plan a week'], flow: 'Weekly \u00b7 only new events \u00b7 Slack' },
  // Run wRy6mdon8tkmzlkmr (task: latest 50 original tweets of @NASA, 2026-12-14)
  'x-tweets-scraper': { run: 'wRy6mdon8tkmzlkmr', input: { usernames: ['NASA'], maxTweetsPerAccount: 50, includeRetweets: false }, cols: ['text', 'likeCount', 'viewCount'],
    rows: [['Add @NASARoman to your phone! We\u2019ve made our telescope\u2019s first images available as phone backgrounds', '55,407', '2,984,119'], ['Get ready for a show! On the night of Dec. 13-14, look up to catch the Geminid meteor shower', '12,240', '1,367,976'], ['Take a close look. You\u2019ve likely seen the first images from our @NASARoman telescope', '10,730', '966,579'], ['\u201cRoman is going to be really changing the game in astronomy.\u201d', '6,098', '820,544']],
    use: ['Brand and competitor tweet tracking', 'New-tweet alerts for founders and officials', 'Tweet datasets for research and AI agents'], flow: 'Daily \u00b7 only new tweets \u00b7 Slack' },
  // Run PZAUW0edmaviGoc6l (London flats for sale, 100 rows); the newest runs of this Actor are monitor tests
  'rightmove-scraper': { run: 'PZAUW0edmaviGoc6l', input: { locations: ['London'], mode: 'buy', propertyTypes: ['flat'], minPrice: 300000, maxPrice: 600000, minBedrooms: 2 }, cols: ['address', 'price', 'pricePerSqft'],
    rows: [['Dinton Road, Colliers Wood', '\u00a3300,000', '\u00a3567'], ['Ardrossan Gardens, Worcester Park, KT4', '\u00a3300,000', '\u00a3464'], ['Mottingham Road, Everest Court Mottingham\u2026', '\u00a3315,000', '\u00a3361'], ['Farrell House, Ronald Street, Shadwell\u2026', '\u00a3300,000', '\u00a3370']],
    use: ['New-listing and price-cut alerts', 'Sold-price and yield research', 'Agent lead lists and AI property search'], flow: 'Hourly \u00b7 only new listings \u00b7 Slack' },
  'invoice-table-json-extractor': { sample: true, input: { documentUrls: ['invoice-2026-114.pdf'], outputFormat: 'json' }, cols: ['description', 'qty', 'amount'],
    rows: [['Website hosting, Nov', '1', '$49.00'], ['Design hours', '12', '$960.00'], ['Domain renewal', '2', '$31.98'], ['Total', '', '$1,040.98']],
    use: ['Bookkeeping and accounting imports', 'Receipts to spreadsheets', 'Tables from PDFs for AI'], flow: 'New PDF in email · extract · Xero via Make' },
};

const out = {};
for (const [name, cfg] of Object.entries(C)) {
  const p = raw[name]?.[cfg.pick];
  if (!p) { console.warn('missing run', name); continue; }
  const input = {};
  for (const k of cfg.keep) if (p.input?.[k] !== undefined) input[k] = cfg.short?.[k] ?? p.input[k];
  for (const [k, v] of Object.entries(input)) if (Array.isArray(v) && v.length > 3) input[k] = v.slice(0, 3);
  let items = p.items.filter(cfg.filter || (() => true));
  if (cfg.distinct) { const seen = new Set(); items = items.filter(r => !seen.has(r[cfg.distinct]) && seen.add(r[cfg.distinct])); }
  const rows = items.slice(0, 4).map(r => cfg.cols.map(([, f]) => { try { return String(f(r) ?? ''); } catch { return ''; } }));
  if (rows.length < 3) console.warn('few rows', name, rows.length);
  out[name] = { run: p.run, input, cols: cfg.cols.map(c => c[0]), rows, use: cfg.use, flow: cfg.flow };
}
for (const [name, s] of Object.entries(STATIC)) out[name] = s;
fs.writeFileSync('data/demos.json', JSON.stringify(out, null, 1));
for (const [n, d] of Object.entries(out)) console.log(n.padEnd(32), JSON.stringify(d.input).slice(0, 70), '\n   ', d.rows.map(r => r.join(' | ')).join('\n    '));

