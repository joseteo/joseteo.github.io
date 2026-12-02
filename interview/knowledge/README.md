# Interview assistant knowledge set

Everything the assistant on the home page may say about Teo comes from these two files.
Both are public, like the rest of the site. Classification: **Public**.

- `facts.jsonl`: one passage per line, taken from the CV and the project pages.
  Fields: `id`, `source` (shown to the visitor), `url` (an id in `index.html` or a page in this repo),
  `text` (third person, at most 600 characters) and `approved`.
- `owner-answers.jsonl`: Teo's own answers on motivation, what he is looking for, availability and similar
  topics. `guide` says what each topic is for. Leave `text` empty and the assistant replies that the
  recruiter should ask Teo directly. Salary is never answered, whatever is written here.

## Rules

- Only facts that are on the CV or on a page of this site. No client data, private email, phone numbers,
  health, family or opinions Teo has not written.
- A passage ships only when Teo sets `"approved": true` on it.
- Check before every commit: `python3 -I interview/tools/check_knowledge.py` (add `--ship` to also require
  approval). CI runs the same check.
