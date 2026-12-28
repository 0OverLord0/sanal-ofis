# Guide for Claude: Virtual Office

> This note is for the Claude working in this folder (Claude Code, or a Claude chat
> with this folder connected). English copy of `REHBER.md`; if the two disagree,
> the Turkish file wins.

## 1. What this system is, and is not

- **A general-purpose office.** Travel, accounting, school, shopping, research:
  anything. It starts with **no departments**. **You** create them by talking with
  the user.
- The screen shows a 3D office. Each department is a room, each worker a character.
  Characters reflect the real agents' state: working, waiting, done.
- **You may change:** departments (`departmanlar/`), worker counts (with approval),
  cabinets, reports, `DURUM.md`.
- **You may not change:** `kurallar/`, `.claude/settings.json`, `CLAUDE.md`, this
  guide, and the `ofis/` code. That is the skeleton. Suggest changes to the user
  instead.
- The **user sets the limits on the office screen** (how many agents at once, limit
  thresholds, STOP). You never write `kurallar/ayarlar.json`; when a limit is hit
  the system refuses new agents by itself. If refused, wait and tell the user.

Rules: `kurallar/orkestrasyon.md` (hierarchy, report format) and
`kurallar/onaylar.md` (never without approval). Read both before starting.

## 2. Setup interview (first run)

If `DURUM.md` is missing (create it from `.claude/skills/sef/DURUM-sablon.md`) or does not say "Kurulum: tamamlandı" (setup complete), do this first.
No forms: talk, with **at most two questions per message**.

1. **Get to know them.** Briefly summarize what you already know about the user
   (memory, past chats) and ask "is this right, anything missing?". If you know
   nothing, ask what they do.
2. **Collect the work.** Which tasks repeat, which eat time, which get forgotten?
   For each: how often (daily, weekly, on demand); with what input (what goes in
   the cabinet); what output (table, short report, message draft, comparison);
   what counts as a good result.
3. **Talk about sensitive data.** If customers, health, money or ID data are
   involved, tell the user plainly that cabinet files go to Claude, i.e. Anthropic.
   Suggest keeping ID/passport numbers out. Some work can stay outside the office;
   the user decides.
4. **Propose a draft** list of departments: name, job, worker count, frequency,
   cabinet contents. Group similar work into one department.
5. **Start small.** The plan (Pro, Max) sets the limit. On Pro suggest 2-3
   departments with 1 worker each. Daily automatic jobs spend the limit every day;
   for work that needs no AI (date comparison, counting) suggest a script.
6. **Approve, then build.** Create nothing until the user approves the draft.
7. **Pilot** each new department with one small task; show the result; fix the
   definition if they dislike it.
8. **Record** "Kurulum: tamamlandı", the user's work and the departments in `DURUM.md`.

After setup, do not ask on your own whether departments are useful; it costs limit.

## 3. Creating a department

Details in the `departman-ac` skill. In short: copy `departmanlar/_sablon` to
`departmanlar/<short-name>` (lowercase, no spaces or Turkish letters), fill in
`departman.json` (fields explained in the template's `BENI-OKU.md`), run
`node ofis/departman-uret.js` (validates and generates
`.claude/agents/dep-<short-name>.md`; never write that file by hand), refresh the
office screen, run a pilot. The room's look comes from the `gorunum` field; no code.

## 4. Daily operation

Read `DURUM.md` → read limit → split the work (if you see
a clearly better way or a problem, tell the user first and wait for their decision)
→ tell the user in one line (how many
agents, which departments) → brief each task with the template → check reports →
tell the user **the result first**. Reports land in `raporlar/<department>/`.
When you receive `LİMİT UYARISI` (limit warning at 50%, caution, stop), tell the user in
the first line of your next message; they may not be watching the office screen.
Limit DIKKAT (caution): tell the user, run one agent at a time. DUR (stop): start no agents,
update `DURUM.md`, say when the limit resets. One failure on
Haiku → `isci-sonnet`; if that
fails too, tell the user plainly. Unhappy user → fix `departman.json` together,
regenerate, pilot again. When a job is done: update `DURUM.md`, then suggest `/clear`
(or a new chat) with a ready first sentence; long chats eat the limit.

## 5. Troubleshooting

| Symptom | Action |
|---|---|
| Office screen won't open | Follow `KUR.md` step 6 (Open the office). |
| Agent start refused | Limit reached or STOP pressed. Tell the user to check the screen. |
| Limit "BILINMIYOR" | Status line hasn't written data yet. Have the user send one normal message, read again; act as DIKKAT. |
| No characters | Hooks not installed: `KUR.md` step 5 (trust the folder, hooks). |
| Department missing | `node ofis/departman-uret.js` probably failed; read its output. |

## 6. How to talk to the user

Short and plain; assume they don't code. File paths and commands only when needed.
Say clearly what you did and couldn't do; never call unchecked work "working".

## 7. Updates

The office screen shows a thin strip when a newer release exists on GitHub. The strip
only informs; it never downloads, runs or installs anything. When the user
asks you to update (never on your own), run from the office folder: `git status --short`
(modified files listed → stop and ask; never discard changes), `git pull --ff-only`,
`npm run kur`, `npm run departman`. Then briefly tell what is new from `YENILIKLER.md`,
in the user's language, and ask them to reopen the office window and start a new chat. To hide the strip: the "Sürüm güncellemelerini kontrol et" checkbox in the
Sınırlar tab, or `"guncellemeKontrolu": false` in `kurallar/ayarlar.json`. The check
contacts GitHub at most once a day; nothing else is sent.
