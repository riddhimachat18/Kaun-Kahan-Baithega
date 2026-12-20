# Seed Data

Loads `riya-ki-shaadi.json` (96 guests, 12 families, 3 events, 18 rules, 1 open clash) into the deployed DynamoDB `kkb-main` table.

## Prerequisites

```bash
pip install boto3
aws configure --profile kkb-winterhacks   # or use environment variables
```

## Run

```bash
# From repo root
python seed/load-seed.py --profile kkb-winterhacks

# Custom region or table
python seed/load-seed.py --region ap-south-1 --table kkb-main --profile kkb-winterhacks
```

## What it writes

| Entity | Count | Key pattern |
|---|---|---|
| Wedding META | 1 | `WED#<id> / META` |
| Membership | 1 | `USER#seed-demo-user / WED#<id>` |
| Events | 3 | `WED#<id> / EVT#<id>` |
| Layouts | 3 | `WED#<id> / EVT#<id>#LAYOUT` |
| Guests | 96 | `WED#<id> / GST#<id>` |
| Families | 12 | `WED#<id> / FAM#<id>` |
| Rules | 18 | `WED#<id> / CON#<id>` |
| RSVPs | ~288 | `WED#<id> / EVT#<id>#RSVP#<gid>` |
| Plans | 1 | `WED#<id> / EVT#<id>#PLAN#<id>` |
| Clashes | 1 | `WED#<id> / CLH#<id>` |

The script is **idempotent** — running it twice overwrites without duplicating.
