from fastapi import APIRouter, Depends

from app.auth import current_user
from app.db import db

router = APIRouter(prefix="/account")

# Supabase has no endless ban, so this is 100 years.
BAN = "876000h"


# Only closed here: an account removed at once could sign up again for a new day of free lessons. The clean-up removes
# it a day later.
@router.delete("", status_code=204)
def delete_account(user_id: str = Depends(current_user)):
    # A second request keeps the first one's time.
    db.table("account_deletions").upsert({"user_id": user_id}, ignore_duplicates=True).execute()
    try:
        db.auth.admin.update_user_by_id(user_id, {"ban_duration": BAN})
    except Exception:
        # The student sees an error and can still sign in, so the account must stay.
        db.table("account_deletions").delete().eq("user_id", user_id).execute()
        raise
