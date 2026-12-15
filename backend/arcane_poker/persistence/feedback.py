"""Private feedback writes under the existing owner and session lock."""

from dataclasses import dataclass, field
from datetime import UTC, datetime, time, timedelta
from math import ceil
from uuid import UUID, uuid4

from psycopg import Connection


@dataclass(frozen=True)
class FeedbackSubmission:
    submission_id: UUID
    category: str
    title: str = field(repr=False)
    message: str = field(repr=False)
    locale: str
    surface: str | None
    contact_email: str | None = field(repr=False)
    transfer_consent_version: str | None = None


class FeedbackConflict(Exception):
    """The submission identifier already belongs to a different or expired report."""


class FeedbackQuota(Exception):
    def __init__(self, seconds: float) -> None:
        self.retry_after = max(1, ceil(seconds))


class FeedbackContactUnavailable(Exception):
    """The optional contact field is closed for new reports."""


def write_feedback(
    conn: Connection, owner: str, report: FeedbackSubmission, *, game_version: str, release: str,
    retention_days: int, contact_days: int, contact_enabled: bool, daily_limit: int,
) -> tuple[UUID, bool]:
    now = conn.execute("select clock_timestamp()").fetchone()[0]
    core = (report.category, report.title, report.message, report.locale, report.surface)
    existing = conn.execute(
        """select receipt_id, category, title, message, locale, surface, contact_email, contact_expires_at, expires_at,
                  to_jsonb(report)->>'transfer_consent_version'
           from arcane_private.feedback_submission as report where owner_id = %s and submission_id = %s""",
        (owner, report.submission_id),
    ).fetchone()
    if existing:
        receipt, category, title, message, locale, surface, contact, contact_expires, expires, transfer_version = existing
        contact_matches = contact == report.contact_email or (contact_expires is not None and contact_expires <= now)
        if (expires <= now or (category, title, message, locale, surface) != core or not contact_matches
                or transfer_version != report.transfer_consent_version):
            raise FeedbackConflict
        return receipt, False
    if report.contact_email and not contact_enabled:
        raise FeedbackContactUnavailable

    short_window = timedelta(minutes=10)
    long_window = timedelta(days=1)
    short_count, short_oldest, long_count, long_oldest = conn.execute(
        """select count(*) filter (where created_at > %s), min(created_at) filter (where created_at > %s),
                  count(*), min(created_at)
           from arcane_private.feedback_submission where owner_id = %s and created_at > %s""",
        (now - short_window, now - short_window, owner, now - long_window),
    ).fetchone()
    deadlines = []
    if short_count >= 2:
        deadlines.append(short_oldest + short_window)
    if long_count >= 5:
        deadlines.append(long_oldest + long_window)
    if deadlines:
        raise FeedbackQuota((max(deadlines) - now).total_seconds())

    day = now.astimezone(UTC).date()
    reserved = conn.execute(
        """insert into arcane_private.feedback_daily_budget as budget (day, accepted) values (%s, 1)
           on conflict (day) do update set accepted = budget.accepted + 1 where budget.accepted < %s
           returning accepted""",
        (day, daily_limit),
    ).fetchone()
    if not reserved:
        tomorrow = datetime.combine(day + long_window, time.min, UTC)
        raise FeedbackQuota((tomorrow - now).total_seconds())

    receipt = uuid4()
    params = (
        owner, report.submission_id, receipt, *core, report.contact_email,
        now + timedelta(days=contact_days) if report.contact_email else None,
        game_version, release, now, now + timedelta(days=retention_days),
    )
    # The unqualified synthetic profile can still run on the pre-expansion schema.
    consent_column, consent_value = "", ""
    if report.transfer_consent_version is not None:
        consent_column, consent_value = ", transfer_consent_version", ", %s"
        params += (report.transfer_consent_version,)
    conn.execute(
        f"""insert into arcane_private.feedback_submission (
                owner_id, submission_id, receipt_id, category, title, message, locale, surface, contact_email,
                contact_expires_at, game_version, release, created_at, expires_at{consent_column}
            ) values (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s{consent_value})""",
        params,
    )
    return receipt, True
