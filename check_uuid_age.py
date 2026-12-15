#!/usr/bin/env python3
"""
Compute how many days old the pinned uuid version is compared to today.
"""

from datetime import datetime, date

# uuid v11.0.0 publish date from npm
pinned_version_date = date(2024, 10, 27)
# Today's date (from system reminder)
today = date(2026, 12, 14)

days_old = (today - pinned_version_date).days

print(f"Pinned version: uuid@11.0.0 (published {pinned_version_date})")
print(f"Today: {today}")
print(f"Days old: {days_old} days")
print(f"Newer major version available: uuid@14.0.3 (published 2026-10-10)")