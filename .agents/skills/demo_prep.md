---
name: demo_prep
description: Use when preparing the CrossExam demo and submission: seed data, cached LLM responses, fallback video, measured impact numbers, comparison slide, PPT template mapping, judge Q&A and rehearsal. Triggers on "demo", "submission", "PPT", "slides", "present", "video", "rehearse", "metrics".
---

# Demo Prep

## 1. Freeze rules
- Feature freeze at least 12 hours before the deadline. After that: bug fixes and demo prep only.
- Dependency freeze from Phase 1 (see `tech_stack.md`).

## 2. Seed data (`scripts/seed_demo.py`)
Creates a workspace "Demo" with:
- 1 main paper (the one with the planned failure) + 4 to 6 related papers/notes/datasets
- Claims already extracted for 2 of the papers (the rest are produced live)
- Clusters and a few suggested links
- One earlier scar so the "pre-applied fix" warning can appear
Idempotent: running it twice resets cleanly.

## 3. Cache everything
- Run the full demo path once online with `ENABLE_SIMULATION_CACHE=true` so every LLM answer is stored.
- Check airplane-mode: the app must complete the demo with no internet.
- Keep embedding model in `production_artifacts/model_cache/`.

## 4. The 3-minute script
| Time | Show | Say (one line) |
|---|---|---|
| 0:00 | Add paper + question | "Research starts as a pile of tabs." |
| 0:20 | Clusters appear, claims extracted | "Agents organize it and pull out testable claims." |
| 0:50 | Skeptic green/red edges, open Why panel | "Not just summaries: every claim is cross-examined, with checked quotes." |
| 1:15 | Run reproduction, approval card, it fails | "Code runs only after we approve. It crashed." |
| 1:30 | Scar node, fix applied, success | "The failure is remembered and fixed. Next time we warn in advance." |
| 1:50 | Ask "what if lr x10", branch diff | "Branch the research like code and see exactly what changed." |
| 2:30 | Pause / reject, budget, leaderboard | "The researcher is always in control." |
| 2:50 | Export, tagline | "Other tools summarize papers. CrossExam cross-examines them." |

## 5. Measure real numbers (no invented stats)
Run on 3 papers. Record in `docs/measurements.md`:
- Setup time to first successful run WITHOUT stored fixes vs WITH stored fixes
- Known failures auto-prevented by pre-applied fixes
- Claims checked, and how many got contradicting evidence
- Time to run a what-if branch vs doing it by hand
Put only measured values on slides, with the method in one line.

## 6. Slides (use the organizers' template exactly)
Map the template sections to content from `docs/` and `tech_stack.md`:
1. Title and team
2. Problem: three gaps
3. Solution: Skeptic, Failure Autopsy, Branch and Diff
4. How it works: 7-step flow with one screenshot per step
5. Key features (matched to the brief's list)
6. Innovation
7. Architecture and tech stack
8. **Comparison with existing systems** (required): Obsidian Canvas/Miro, Notion AI, Zotero, ResearchRabbit/Connected Papers, Elicit/Consensus, Papers with Code, Jupyter/Colab. Re-check each tool's current features before presenting
9. Impact with measured numbers
10. Feasibility, simulated parts stated openly, future scope
11. Demo link / video, thanks

## 7. Fallback video
- Record the full demo (screen + voice) after the second clean rehearsal.
- Keep it under the time limit, export MP4, store a copy on phone and in the cloud.
- Submit/link it if the platform allows; also have it ready for the live round.

## 8. Rehearsal checklist
- [ ] Two full runs in a row without touching code
- [ ] One run on a clean machine or fresh folder following `README.md`
- [ ] Battery, charger, mobile hotspot, HDMI adapter
- [ ] Backup: video, screenshots, exported Markdown
- [ ] Each teammate can answer 3 questions from `ask_crossexam_persona.md`
- [ ] Wi-Fi off test passed
