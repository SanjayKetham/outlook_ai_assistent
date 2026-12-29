"""Sample inbox messages shown only when no Microsoft Graph token is configured.

Clearly labelled `source: "sample"` by the API so users always know whether
they are viewing live Graph mail or local demo messages.
"""
from __future__ import annotations

SAMPLE_PROFILE = {
    "display_name": "Demo User",
    "email": "demo.user@contoso.com",
}

SAMPLE_MESSAGES: list[dict] = [
    {
        "id": "sample-1",
        "folder": "inbox",
        "subject": "Welcome Onboard - Monthly Reporting and Invoice Submission",
        "from_name": "Darnal, Kavita",
        "from_address": "kavita.darnal@contoso.com",
        "to_recipients": [
            {"name": "Ketham, Sanjay", "address": "sanjay.ketham@contoso.com"},
            {"name": "Simhadri, Devalla", "address": "devalla.simhadri@contoso.com"},
            {"name": "Yadav, Sourav", "address": "sourav.yadav@contoso.com"},
        ],
        "cc_recipients": [
            {"name": "Mehta, Anshika", "address": "anshika.mehta@contoso.com"},
        ],
        "received_at": "2026-12-28T10:36:00+00:00",
        "body_preview": "Hi Team, A warm welcome onboard! Please find the attached files for monthly reporting...",
        "body_text": (
            "Hi Team,\n\n"
            "A warm welcome onboard!\n"
            "We are happy to have you with us.\n\n"
            "Please find the attached files for your reference. To ensure everything runs smoothly, "
            "request you to kindly follow the below timelines for sharing the required documents:\n\n"
            "1. Timesheet Report: Please share the Excel sheet on each working day by 6:00 PM.\n"
            "2. Monthly Deliverables: Please share the Excel sheet on the last working day of every month.\n"
            "3. Invoice Submission: Please submit your signed invoice by the 3rd working day of the next month.\n\n"
            "Please confirm once you have reviewed the templates.\n\n"
            "Regards,\nKavita Darnal"
        ),
        "body_html": None,
        "conversation_id": "conv-welcome-1",
        "is_read": True,
        "has_attachments": True,
        "attachments": [
            {"name": "TimesheetReport.xlsx", "size_label": "Saved to OneDrive"},
            {"name": "Invoice_Month_Year_Name.xlsx", "size_label": "28 KB"},
            {"name": "Month_Deliverables.xlsx", "size_label": "25 KB"},
        ],
        "is_flagged": True,
        "is_pinned": True,
        "inference_classification": "focused",
        "is_external": False,
        "group": "Pinned",
    },
    {
        "id": "sample-2",
        "folder": "inbox",
        "subject": "Invoice Submission for Stipend Processing",
        "from_name": "Kumar, Biresh",
        "from_address": "biresh.kumar@contoso.com",
        "to_recipients": [
            {"name": "Ketham, Sanjay", "address": "sanjay.ketham@contoso.com"},
        ],
        "cc_recipients": [],
        "received_at": "2026-12-28T13:12:00+00:00",
        "body_preview": "Hi Sanjay, I am out of office until Wednesday. Please send your updated stipend invoice before Friday...",
        "body_text": (
            "Hi Sanjay,\n\n"
            "I am currently OOO and back on Wednesday.\n"
            "Please send your updated stipend invoice along with the approved timesheet before Friday, "
            "January 2, 2027, so payroll can process it in this cycle.\n\n"
            "Make sure the PO number is included at the top of the PDF.\n\n"
            "Thanks,\nBiresh"
        ),
        "body_html": None,
        "conversation_id": "conv-invoice-2",
        "is_read": False,
        "has_attachments": False,
        "attachments": [],
        "is_flagged": False,
        "is_pinned": False,
        "inference_classification": "focused",
        "is_external": False,
        "group": "Today",
    },
    {
        "id": "sample-3",
        "folder": "inbox",
        "subject": "Daily Engineering Digest - Release Readiness Checklist",
        "from_name": "Pandey, Santosh",
        "from_address": "santosh.pandey@external-partner.com",
        "to_recipients": [
            {"name": "All Engineering", "address": "eng@contoso.com"},
        ],
        "cc_recipients": [],
        "received_at": "2026-12-28T10:21:00+00:00",
        "body_preview": "External summary of open release blockers, QA sign-off schedule, and API latency targets...",
        "body_text": (
            "Hi Everyone,\n\n"
            "Here is today's engineering digest:\n"
            "- Backend API latency is steady at 140ms p95.\n"
            "- Two QA regression tickets remain open on the auth refresh flow.\n"
            "- Release freeze begins Thursday at 12:00 PM.\n\n"
            "Action needed: Team leads must update ticket statuses before Wednesday EOD.\n\n"
            "Best regards,\nSantosh"
        ),
        "body_html": None,
        "conversation_id": "conv-digest-3",
        "is_read": True,
        "has_attachments": False,
        "attachments": [],
        "is_flagged": False,
        "is_pinned": False,
        "inference_classification": "focused",
        "is_external": True,
        "group": "Today",
    },
    {
        "id": "sample-4",
        "folder": "inbox",
        "subject": "Access Request Approval - Outlook AI Assistant Repo",
        "from_name": "Mehta, Anshika",
        "from_address": "anshika.mehta@contoso.com",
        "to_recipients": [
            {"name": "Ketham, Sanjay", "address": "sanjay.ketham@contoso.com"},
        ],
        "cc_recipients": [
            {"name": "Darnal, Kavita", "address": "kavita.darnal@contoso.com"},
        ],
        "received_at": "2026-12-24T11:45:00+00:00",
        "body_preview": "Please confirm the list of developers who need read/write access to the POC repository...",
        "body_text": (
            "Hi Sanjay,\n\n"
            "Could you please confirm which team members need read/write access to the Outlook AI Assistant "
            "POC repository? We will apply the permissions by Monday noon.\n\n"
            "Also let me know if Graph Mail.Read delegated scope is sufficient for the demo.\n\n"
            "Thanks,\nAnshika"
        ),
        "body_html": None,
        "conversation_id": "conv-access-4",
        "is_read": True,
        "has_attachments": False,
        "attachments": [],
        "is_flagged": False,
        "is_pinned": False,
        "inference_classification": "other",
        "is_external": False,
        "group": "Last Week",
    },
    {
        "id": "sample-5",
        "folder": "sentitems",
        "subject": "Re: Welcome Onboard - Monthly Reporting and Invoice Submission",
        "from_name": "Demo User",
        "from_address": "demo.user@contoso.com",
        "to_recipients": [
            {"name": "Darnal, Kavita", "address": "kavita.darnal@contoso.com"},
        ],
        "cc_recipients": [],
        "received_at": "2026-12-28T11:05:00+00:00",
        "body_preview": "Thank you Kavita, I have received the templates and will follow the daily timesheet schedule.",
        "body_text": (
            "Hi Kavita,\n\n"
            "Thank you for sharing the onboarding templates. I will make sure to submit the daily timesheet "
            "and monthly deliverables on schedule.\n\n"
            "Best regards,\nDemo User"
        ),
        "body_html": None,
        "conversation_id": "conv-welcome-1",
        "is_read": True,
        "has_attachments": False,
        "attachments": [],
        "is_flagged": False,
        "is_pinned": False,
        "inference_classification": "focused",
        "is_external": False,
        "group": "Today",
    },
    {
        "id": "sample-6",
        "folder": "drafts",
        "subject": "POC Demo Agenda - Outlook AI Assistant with Ollama",
        "from_name": "Demo User",
        "from_address": "demo.user@contoso.com",
        "to_recipients": [
            {"name": "Darnal, Kavita", "address": "kavita.darnal@contoso.com"},
        ],
        "cc_recipients": [],
        "received_at": "2026-12-28T12:15:00+00:00",
        "body_preview": "Draft agenda for Thursday noon demo covering email summarization and AI reply drafting...",
        "body_text": (
            "Hi Kavita,\n\n"
            "Here is the draft agenda for Thursday's demo:\n"
            "1. Connect Microsoft Graph read-only access\n"
            "2. Run local Ollama summarization (qwen2.5:3b)\n"
            "3. Generate and review an AI draft reply\n\n"
            "Please share any feedback before Wednesday.\n\n"
            "Regards,\nDemo User"
        ),
        "body_html": None,
        "conversation_id": "conv-draft-6",
        "is_read": True,
        "has_attachments": False,
        "attachments": [],
        "is_flagged": False,
        "is_pinned": False,
        "inference_classification": "focused",
        "is_external": False,
        "group": "Today",
    },
]
