# MEDIMATE AI Requirements
- Caregiver signup/login/logout/forgot (dev reset code shown; production needs email service).
- Family: add father/mother/other, generate 30-min single-use join code, parent joins with name only (no email), unlink/remove/re-link.
- Medications CRUD with name/strength/dose/times/dates/instructions/image URL; daily logs auto-created; history preserved.
- Caregiver dashboard: counts, today's confirmed/awaiting, next doses, alerts, last activity per member.
- Senior dashboard: Arabic RTL, large fonts/buttons, next dose highlighted, manual confirm (voice never sole proof), snooze 15m, help request, voice assistant entry.
- Reminders: in-app remind button creates alert + reminder_sent status; snooze supported. Push notifications require PWA/service-worker infra — in-app polling every 15s implemented; note limitation.
- AI assistant: backend LLM grounded in scoped DB facts, Arabic answers, no diagnosis/dose advice, graceful error if AI unavailable. History saved.
- OCR/scanner: camera/upload → vision LLM JSON with confidence → human review/edit → save only on confirm. Errors shown clearly.
- Voice: browser TTS (ar-EG) with rate control + STT where supported; unsupported browsers fall back to typing with message.
