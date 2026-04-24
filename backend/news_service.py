import feedparser
import httpx
from datetime import datetime
from typing import List, Dict

BANKING_RSS_FEEDS = [
    {
        "url": "https://www.bis.org/rss/press_releases.rss",
        "source": "BIS",
        "category": "Regulation"
    },
    {
        "url": "https://feeds.bbci.co.uk/news/business/rss.xml",
        "source": "BBC Business",
        "category": "Banking & Finance"
    },
    {
        "url": "https://www.ft.com/rss/home/uk",
        "source": "Financial Times",
        "category": "Finance"
    },
    {
        "url": "https://feeds.reuters.com/reuters/businessNews",
        "source": "Reuters Business",
        "category": "Business"
    },
    {
        "url": "https://www.risk.net/rss",
        "source": "Risk.net",
        "category": "Risk Management"
    },
    {
        "url": "https://www.bankingexchange.com/rss",
        "source": "Banking Exchange",
        "category": "Banking"
    },
]

BANKING_KEYWORDS = [
    "bank", "banking", "finance", "financial", "risk", "compliance",
    "regulation", "regulatory", "aml", "fraud", "credit", "interest rate",
    "central bank", "basel", "capital", "liquidity", "fintech", "loan",
    "mortgage", "deposit", "kyc", "gdpr", "money laundering"
]


def _is_banking_relevant(title: str, summary: str = "") -> bool:
    text = (title + " " + summary).lower()
    return any(kw in text for kw in BANKING_KEYWORDS)


def fetch_news() -> List[Dict]:
    articles = []
    seen_urls = set()

    for feed_info in BANKING_RSS_FEEDS:
        try:
            feed = feedparser.parse(feed_info["url"])
            for entry in feed.entries[:10]:
                url = getattr(entry, "link", "")
                if not url or url in seen_urls:
                    continue

                title = getattr(entry, "title", "No title")
                summary = getattr(entry, "summary", "")

                # For non-banking-specific feeds, filter by keywords
                if feed_info["source"] not in ("BIS", "Risk.net", "Banking Exchange"):
                    if not _is_banking_relevant(title, summary):
                        continue

                # Parse date
                published = None
                if hasattr(entry, "published_parsed") and entry.published_parsed:
                    try:
                        published = datetime(*entry.published_parsed[:6])
                    except Exception:
                        published = datetime.utcnow()
                else:
                    published = datetime.utcnow()

                seen_urls.add(url)
                articles.append({
                    "title": title[:490],
                    "summary": summary[:800] if summary else "",
                    "url": url[:990],
                    "source": feed_info["source"],
                    "category": feed_info["category"],
                    "published_at": published,
                })
        except Exception:
            continue

    articles.sort(key=lambda x: x["published_at"], reverse=True)
    return articles[:50]
