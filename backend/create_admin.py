"""
create_admin.py
----------------
Standalone helper script to create (or reset the password of) an admin
account in the CivicNetra database.

WHY THIS SCRIPT EXISTS
-----------------------
The public `/register` API endpoint (app/routers/users.py -> crud.create_user)
always hard-codes role="citizen" for security reasons — there is no sign-up
flow for admins anywhere in the UI or API. That means, on a fresh database,
there is no admin account to log in with, which is why the Admin Login page
always fails.

This script does NOT modify any existing backend file — it only reuses the
existing database/models/auth modules to insert or update one row in the
`users` table. Run it once after your database is up and `backend/.env`
is configured with a valid DATABASE_URL.

USAGE
-----
    cd backend
    python create_admin.py
    # or with custom values:
    python create_admin.py --email admin@civicnetra.gov.in --password Admin@123 --name "City Admin"

The default email/password below match the placeholder values already
shown on the Admin Login screen (src/app/components/admin/AdminLogin.tsx),
so running the script with no arguments will make that screen work out
of the box.
"""

import argparse
import sys

from app.database import SessionLocal
from app.models import User
from app.auth import hash_password


def create_or_update_admin(email: str, password: str, name: str, phone: str | None):
    db = SessionLocal()
    try:
        email_clean = email.strip().lower()
        existing = db.query(User).filter(User.email == email_clean).first()

        if existing:
            existing.password_hash = hash_password(password)
            existing.role = "admin"
            existing.full_name = name
            db.commit()
            print(f"✅ Existing user updated to admin: {email_clean}")
        else:
            new_admin = User(
                full_name=name,
                email=email_clean,
                password_hash=hash_password(password),
                phone=phone,
                role="admin",
                department=None,
                reward_points=0,
                badge=None,
            )
            db.add(new_admin)
            db.commit()
            print(f"✅ Admin account created: {email_clean}")

        print(f"   You can now log in at /admin/login with:")
        print(f"   Email:    {email_clean}")
        print(f"   Password: {password}")
    except Exception as e:
        db.rollback()
        print(f"❌ Failed to create admin account: {e}")
        sys.exit(1)
    finally:
        db.close()


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Create or reset a CivicNetra admin account.")
    parser.add_argument("--email", default="admin@civicnetra.gov.in", help="Admin login email")
    parser.add_argument("--password", default="Admin@123", help="Admin login password")
    parser.add_argument("--name", default="City Admin", help="Admin display name")
    parser.add_argument("--phone", default=None, help="Optional phone number")
    args = parser.parse_args()

    create_or_update_admin(args.email, args.password, args.name, args.phone)
