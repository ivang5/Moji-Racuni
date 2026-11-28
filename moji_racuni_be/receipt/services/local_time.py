"""
Vremena računa i prijava se čuvaju kao lokalno (srpsko) vreme označeno kao UTC: tako ih upisuje
uvoz računa i tako ih FE prikazuje (dayjs.utc).
"""
import datetime as dt
from zoneinfo import ZoneInfo

from django.utils import timezone

LOCAL_TIME_ZONE = ZoneInfo("Europe/Belgrade")


def to_local_wall_time(moment):
    """Pretvara vreme sa vremenskom zonom u lokalno vreme označeno kao UTC, bez delova sekunde."""
    return moment.astimezone(LOCAL_TIME_ZONE).replace(tzinfo=dt.timezone.utc, microsecond=0)


def local_wall_time_now():
    return to_local_wall_time(timezone.now())
