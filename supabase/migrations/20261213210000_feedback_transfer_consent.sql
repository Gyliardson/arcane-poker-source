-- Expand in place. created_at is the server time of the first accepted report.
-- Existing staging reports and the previous closed production image remain compatible.
alter table arcane_private.feedback_submission
    add column transfer_consent_version text
        check (octet_length(transfer_consent_version) between 1 and 80);
