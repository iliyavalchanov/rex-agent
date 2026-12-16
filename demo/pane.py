#!/usr/bin/env python3
import base64
import json
import os
import shutil
import signal
import sys
import textwrap
import time

DIM, BOLD, RESET = "\033[2m", "\033[1m", "\033[0m"
GREEN, ORANGE, BLUE, RED, YELLOW = "\033[32m", "\033[38;5;209m", "\033[38;5;111m", "\033[31m", "\033[33m"

SCENES = {
    "flaky": {
        "title": "Fix flaky checkout test",
        "state": "done",
        "body": [
            ("user", "run the checkout test suite and tell me what is slow"),
            ("tool", "Bash(pytest tests/checkout --durations 3 -q)", ["2.41s call  test_totals.py::test_totals_with_discount", "1.98s call  test_shipping.py::test_free_shipping_limit", "42 passed in 9.3s"]),
            ("say", "Two tests take most of the time. Both create 200 products through the API. A factory that writes to the database directly would cut the suite to about 3 seconds."),
            ("user", "ok do that"),
            ("tool", "Update(tests/factories.py)", ["31 + def make_products(n, **fields):", "32 +     rows = [Product(**fields) for _ in range(n)]", "33 +     return Product.objects.bulk_create(rows)"]),
            ("tool", "Bash(pytest tests/checkout -q)", ["42 passed in 2.9s"]),
            ("say", "The suite now runs in 2.9 seconds."),
            ("done", "Worked for 1m 05s"),
            ("user", "the checkout totals test fails about one run in ten. find out why"),
            ("say", "I ran the test 50 times and it failed 6 times. Each failure had a cart with two extra items."),
            ("tool", "Bash(pytest tests/checkout/test_totals.py --count 50 -q)", ["44 passed, 6 failed in 41.2s"]),
            ("say", "The cause is a shared fixture. `cart` in conftest.py has session scope, so two tests write to the same cart when they run in parallel."),
            ("tool", "Update(tests/conftest.py)", ["12 - @pytest.fixture(scope=\"session\")", "12 + @pytest.fixture"]),
            ("tool", "Bash(pytest tests/checkout --count 50 -q -n 4)", ["600 passed in 58.7s"]),
            ("tool", "Bash(git commit -am \"Give each test its own cart\")", ["[fix/cart-fixture 8d2e41c] Give each test its own cart", "1 file changed, 1 insertion(+), 1 deletion(-)"]),
            ("say", "The test passed 50 runs in a row with 4 workers. The commit is on the branch fix/cart-fixture and is not pushed. Tell me if you want a pull request."),
            ("done", "Worked for 3m 12s"),
        ],
    },
    "react": {
        "title": "Upgrade to React 19",
        "agent": "codex",
        "state": "working",
        "body": [
            ("user", "what version of react are we on and what blocks an upgrade"),
            ("tool", "Bash(pnpm why react)", ["react 18.2.0", "react-dom 18.2.0", "3 dependents pin react 18"]),
            ("say", "The app is on 18.2. Three packages pin React 18: react-select 5.7, our fork of react-table and storybook 7. New versions of all three support 19."),
            ("tool", "Bash(pnpm up react-select@latest storybook@latest)", ["Packages: +41 -37", "Done in 18.4s"]),
            ("done", "Worked for 48s"),
            ("user", "upgrade the web app to react 19 and fix what breaks"),
            ("say", "I upgraded react and react-dom to 19.0 and ran the type check. 14 files fail."),
            ("tool", "Bash(pnpm tsc --noEmit)", ["Found 31 errors in 14 files."]),
            ("say", "Most errors are the removed `defaultProps` on function components and the new ref type. I am fixing them file by file."),
            ("tool", "Update(src/components/PriceTag.tsx)", ["8 - PriceTag.defaultProps = { currency: \"EUR\" }", "3 + export function PriceTag({ amount, currency = \"EUR\" }: Props) {"]),
            ("tool", "Update(src/components/Modal.tsx)", ["21 - const Modal = forwardRef<HTMLDivElement, Props>((props, ref) => {", "21 + function Modal({ ref, ...props }: Props & { ref?: Ref<HTMLDivElement> }) {"]),
            ("tool", "Bash(pnpm tsc --noEmit)", ["Found 9 errors in 4 files."]),
            ("say", "22 errors are gone. The last 9 are in the table code, where our fork still uses the old ref type."),
            ("work", "Fixing type errors… (6m 40s · ↓ 22.4k tokens)"),
        ],
    },
    "applicants": {
        "title": "Screen 14 backend applicants",
        "agent": "codex",
        "state": "done",
        "body": [
            ("user", "screen the applicants for the backend role. the CVs are in hiring/backend/cv"),
            ("tool", "Bash(ls hiring/backend/cv | wc -l)", ["14"]),
            ("tool", "Read(hiring/backend/role.md)", ["Read 41 lines"]),
            ("say", "The role asks for three things: 4 years of Python, PostgreSQL, and work on payments. I read all 14 CVs against these three points."),
            ("tool", "Write(hiring/backend/shortlist.md)", ["Wrote 38 lines"]),
            ("say", "4 applicants meet all three points. 6 meet two of them. 4 have no backend experience."),
            ("say", "The strongest is CV 07: 6 years at a payment provider and the lead role in a PostgreSQL migration."),
            ("say", "Two CVs have a gap of more than a year. I put a question for each in the shortlist."),
            ("done", "Worked for 4m 36s"),
        ],
    },
    "followup": {
        "title": "Follow-up email to Halden Foods",
        "state": "blocked",
        "body": [
            ("user", "write the follow-up to Halden Foods after yesterday's call. my notes are in calls/halden-2.md"),
            ("tool", "Read(calls/halden-2.md)", ["Read 58 lines"]),
            ("say", "Three points were open after the call: the price of the pilot, who signs, and the start date. The email answers each one in a short paragraph and proposes 14 January for the kickoff."),
            ("say", "The email has 140 words. Next I save it as a draft in your mail app. I do not send it."),
        ],
        "ask": {
            "kind": "Tool use",
            "command": "mail - create_draft(\"Pilot: next steps\") (MCP)",
            "why": "Save the reply to Halden Foods as a draft",
            "options": ["Yes", "Yes, and don't ask again for this tool", "No, and tell Claude what to do differently (esc)"],
        },
    },
    "pitch": {
        "title": "Pitch deck from the Kelvane call",
        "state": "working",
        "body": [
            ("user", "what did Kelvane Tools say about their order process on the call"),
            ("tool", "Read(calls/kelvane-discovery.md)", ["Read 412 lines"]),
            ("say", "Orders arrive by email as PDF files. Two people type each order into the ERP system. That takes 6 minutes per order, and they get about 180 orders a day. They named wrong item numbers as the main problem."),
            ("done", "Worked for 38s"),
            ("user", "make the pitch deck from that call. 8 slides, their numbers, no general AI slides"),
            ("say", "The deck follows their own words: the problem, what it costs, the pilot, the price."),
            ("tool", "Bash(python tools/hours.py --orders 180 --minutes 6)", ["18.0 hours per day", "4,500 hours per year"]),
            ("say", "Slide 2 now has the number: 4,500 hours a year go on typing orders."),
            ("tool", "Write(pitch/kelvane/deck.md)", ["Wrote 96 lines"]),
            ("tool", "Bash(python tools/build_deck.py pitch/kelvane/deck.md)", ["8 slides", "pitch/kelvane/deck.pptx"]),
            ("say", "The deck has 8 slides. Slide 5 still needs a customer example from manufacturing. I am reading the case studies."),
            ("tool", "Bash(grep -l \"manufactur\" case-studies/*.md)", ["case-studies/metal-parts.md", "case-studies/packaging-plant.md"]),
            ("work", "Adding the case study… (3m 20s · ↓ 11.2k tokens)"),
        ],
    },
    "contract": {
        "title": "Redline the Brenmoor contract",
        "state": "idle",
        "body": [
            ("user", "read the supply contract from Brenmoor and tell me what is unusual"),
            ("tool", "Bash(pandoc contracts/brenmoor-v2.docx -t plain | wc -w)", ["6240"]),
            ("say", "The contract has 6,240 words in 19 clauses. Three clauses are unusual."),
            ("say", "1. Clause 7.2 lets them change prices with 14 days of notice. 90 days is usual."),
            ("say", "2. Clause 11 limits their liability to the fees of one month. Our liability has no limit."),
            ("say", "3. Clause 15.4 renews the contract for 3 years, unless we cancel 6 months before the end."),
            ("done", "Worked for 1m 52s"),
            ("user", "redline it. 90 days for prices, the same liability limit for both sides, renewal for 1 year"),
            ("tool", "Bash(python tools/redline.py contracts/brenmoor-v2.docx)", ["3 clauses changed, 11 tracked changes", "contracts/brenmoor-v3.docx"]),
            ("say", "The new file is contracts/brenmoor-v3.docx, with tracked changes. I changed clauses 7.2, 11 and 15.4 and nothing else."),
            ("say", "One point for your lawyer: clause 18 puts disputes before a court in their country. I did not change it."),
            ("done", "Worked for 2m 44s"),
        ],
    },
    "investor": {
        "title": "Investor update for November",
        "state": "working",
        "body": [
            ("user", "what were revenue and cash at the end of November"),
            ("tool", "Bash(python finance/kpis.py --month 2026-11)", ["MRR        EUR 84.2K   (+6.1%)", "Cash       EUR 1.31M", "Runway     19 months", "Customers  47   (+3)"]),
            ("say", "MRR is EUR 84.2K, up 6.1% from October. Cash is EUR 1.31M, which gives 19 months of runway. Three new customers signed."),
            ("done", "Worked for 14s"),
            ("user", "write the investor update for November. same sections as October, half a page"),
            ("tool", "Read(reports/2026-10.md)", ["Read 64 lines"]),
            ("say", "October had five sections: numbers, wins, problems, hiring, asks. I keep that order."),
            ("tool", "Write(reports/2026-11.md)", ["Wrote 52 lines"]),
            ("say", "The draft is in. The problems section names the two customers that paused, with the reason for each."),
            ("work", "Checking every number against the ledger… (2m 31s · ↓ 6.8k tokens)"),
        ],
    },
    "blog": {
        "title": "Rework the blog post on pricing",
        "agent": "codex",
        "state": "idle",
        "body": [
            ("user", "rework my post on pricing. it is too long and the point comes late"),
            ("tool", "Read(posts/pricing-per-seat.md)", ["Read 148 lines"]),
            ("say", "The post has 1,900 words. Its main point is that a price per seat punishes your best customers. That point first comes in paragraph 9."),
            ("tool", "Update(posts/pricing-per-seat.md)", ["Updated with 61 additions and 112 removals"]),
            ("say", "The post now has 940 words and opens with the main point. I cut the history of pricing models and kept your two customer stories."),
            ("say", "The title is still yours. Two other titles are in a comment at the top of the file."),
            ("done", "Worked for 3m 05s"),
        ],
    },
    "orchestrator": {
        "title": "Orchestrator",
        "state": "idle",
        "input": True,
        "body": [
            ("user", "start three agents in the shop repo: gift cards, the tax rounding bug, and codex for the api docs"),
            ("tool", "Bash(rex-agent start --batch '[{\"dir\": \"~/shop\", \"name\": \"gift-cards\", …')", ["Started 3: gift-cards, tax-rounding, api-docs."]),
            ("say", "Three agents run now: two in Claude Code and one in Codex. Each has its own tab and its own branch."),
            ("user", "how are they doing?"),
            ("tool", "Bash(rex-agent --json --detail)", ["[{\"name\": \"tax-rounding\", \"state\": \"done\", \"ship\": {\"branch\": …"]),
            ("say", "Two are done. Tax rounding: the total was rounded twice, and the fix has a test. API docs: 14 endpoints have an example now. Both have a commit that is not pushed. Gift cards still works on the refund case."),
            ("user", "ship the two that are done"),
            ("tool", "Bash(rex-agent tell tax-rounding \"ship\" && rex-agent tell api-docs \"ship\")", ["Typed into tax-rounding (Fix the tax rounding) and pressed Enter.", "Typed into api-docs (Examples for the API docs) and pressed Enter."]),
            ("say", "Both push their branch and open a pull request now."),
        ],
    },
    "phone": {
        "title": "Orchestrator on the phone",
        "state": "idle",
        "body": [
            ("user", "what waits for me?"),
            ("tool", "Bash(rex-agent --json --detail)", ["[{\"name\": \"sales-7c\", \"state\": …"]),
            ("say", "One session needs you. The follow-up to Halden Foods asks if it may save the email as a draft."),
            ("say", "Two are done. The checkout test is fixed and has a commit to ship. The shortlist for the backend role is ready: 4 of 14 applicants fit."),
            ("user", "yes to the draft, and ship the checkout fix"),
            ("tool", "Bash(rex-agent press sales-7c 1)", ["Pressed 1 in sales-7c."]),
            ("tool", "Bash(rex-agent tell shop-3f \"ship\")", ["Typed into shop-3f and pressed Enter."]),
            ("say", "The draft is saved. The checkout fix opens its pull request now."),
        ],
    },
    "resumed": {
        "title": "Pricing page: seats or usage",
        "state": "idle",
        "body": [
            ("user", "we lose small teams on the pricing page. compare a price per seat with a price per use"),
            ("tool", "Read(research/pricing-interviews.md)", ["Read 236 lines"]),
            ("say", "9 of the 12 teams in the interviews stopped at the minimum of 5 seats. None of them stopped at the price itself."),
            ("user", "so what do we do"),
            ("say", "Drop the minimum, keep the price per seat, and add a free plan for 2 people. A price per use scared 7 of the 12, because they cannot plan it."),
            ("tool", "Write(pricing/decision.md)", ["Wrote 31 lines"]),
            ("say", "The decision and the numbers behind it are in pricing/decision.md. The open point is the price for a whole year."),
            ("done", "Worked for 6m 18s"),
        ],
    },
}
STAGE = os.path.join(os.path.dirname(os.path.abspath(__file__)), ".state", "stage.json")


def osc(text):
    sys.stdout.write("\033]%s\033\\" % text)


def report(scene):
    state = scene["state"]
    msg = base64.b64encode(scene["title"].encode()).decode()
    pairs = "state=%s:app=%s:msg=%s" % (state, scene.get("agent", "claude-code"), msg)
    if state == "blocked":
        pairs = "state=blocked:kind=permission:app=claude-code:msg=%s" % msg
    osc("7501;" + pairs)


def wrap(text, width, first, rest):
    lines = textwrap.wrap(text, max(20, width - len(first))) or [""]
    return [first + lines[0]] + [rest + l for l in lines[1:]]


def codex_body(scene, cols):
    out, width = [], cols - 2
    for item in scene["body"]:
        if item[0] == "user":
            out.extend(BOLD + "› " + RESET + l.strip() if n == 0 else "  " + l.strip() for n, l in enumerate(wrap(item[1], width, "  ", "  ")))
        elif item[0] == "say":
            out.extend("• " + l.strip() if n == 0 else l for n, l in enumerate(wrap(item[1], width, "  ", "  ")))
        elif item[0] == "tool":
            name, _, rest = item[1].partition("(")
            verb = {"Bash": "Ran", "Read": "Read", "Write": "Wrote", "Update": "Edited"}[name]
            out.append((DIM + "• " + RESET + BOLD + verb + RESET + " " + rest[:-1])[:width + 12])
            out.extend(DIM + ("  └ " if n == 0 else "    ") + l[:width - 5] + RESET for n, l in enumerate(item[2]))
        elif item[0] == "done":
            out.append(DIM + "  " + item[1] + RESET)
        elif item[0] == "work":
            out.append("• " + BOLD + "Working" + RESET + DIM + " (" + item[1].split("(")[1].split(" ·")[0] + " • esc to interrupt)" + RESET)
        out.append("")
    return out


def body_lines(scene, cols):
    if scene.get("agent") == "codex":
        return codex_body(scene, cols)
    out = []
    width = cols - 2
    for item in scene["body"]:
        kind = item[0]
        if kind == "user":
            for n, l in enumerate(wrap(item[1], width, "  ", "  ")):
                out.append(DIM + ("❯ " if n == 0 else "  ") + l.strip() + RESET)
        elif kind == "say":
            lines = wrap(item[1], width, "  ", "  ")
            out.append("● " + lines[0].strip())
            out.extend(lines[1:])
        elif kind == "tool":
            out.append(GREEN + "●" + RESET + " " + BOLD + item[1][:width - 2] + RESET)
            for n, l in enumerate(item[2]):
                mark = "  ⎿ " if n == 0 else "    "
                color = RED if l.lstrip()[:5].find(" - ") > 0 else GREEN if l.lstrip()[:5].find(" + ") > 0 else DIM
                out.append(DIM + mark + RESET + color + l[:width - 5] + RESET)
        elif kind == "done":
            out.append(DIM + "✻ " + item[1] + RESET)
        elif kind == "work":
            out.append(ORANGE + "✻ " + item[1] + RESET)
        out.append("")
    return out


def foot_lines(scene, cols):
    rule = DIM + "─" * (cols - 2) + RESET
    if scene.get("agent") == "codex":
        return [rule, BOLD + "› " + RESET + DIM + "Ask Codex to do anything" + RESET, rule, DIM + "  ? for shortcuts" + RESET]
    ask = scene.get("ask")
    if ask:
        out = [BLUE + "─" * (cols - 2) + RESET, " " + BOLD + ask["kind"] + RESET, "", "   " + ask["command"], DIM + "   " + ask["why"] + RESET, "",
               " Do you want to proceed?"]
        for n, option in enumerate(ask["options"], 1):
            out.append((BLUE + " ❯ %d. %s" + RESET) % (n, option) if n == 1 else "   %d. %s" % (n, option))
        return out
    hint = "esc to interrupt" if scene["state"] == "working" else "shift+tab to cycle"
    typed = wrap(scene.get("typed", ""), cols - 4, "", "")
    prompt = ["❯ " + typed[0]] + ["  " + l for l in typed[1:]]
    if scene.get("input"):
        prompt[-1] += "\033[7m \033[0m"
    return [rule, *prompt, rule, YELLOW + "  ⏵⏵ auto mode on" + RESET + DIM + " (%s)" % hint + RESET]


def staged(scene):
    """The scene as far as the recording has come: the first lines of its body, and the text in its prompt box."""
    if not scene.get("input"):
        return scene
    try:
        with open(STAGE) as f:
            stage = json.load(f)
    except (OSError, ValueError):
        stage = {}
    body = list(scene["body"][:stage.get("lines", 0)])
    if stage.get("work"):
        body.append(("work", stage["work"]))
    return dict(scene, body=body, typed=stage.get("typed", ""), state="working" if stage.get("work") else "idle")


def draw(scene):
    scene = staged(scene)
    cols, rows = shutil.get_terminal_size((80, 24))
    body, foot = body_lines(scene, cols), foot_lines(scene, cols)
    room = max(1, rows - len(foot))
    body = body[-room:]
    sys.stdout.write("\033[H\033[2J" + "\r\n".join(" " + l for l in body + foot))
    sys.stdout.flush()


def main():
    scene = SCENES[sys.argv[1]]
    sys.stdout.write("\033[?1049h\033[?25l")
    osc("2;" + scene["title"])
    report(scene)
    signal.signal(signal.SIGWINCH, lambda *_: draw(scene))
    signal.signal(signal.SIGTERM, lambda *_: sys.exit(0))
    draw(scene)
    try:
        last = None
        while True:
            if not scene.get("input"):
                time.sleep(3600)
            now = os.path.getmtime(STAGE) if os.path.exists(STAGE) else None
            if now != last:
                last = now
                draw(scene)
            time.sleep(0.04)
    except KeyboardInterrupt:
        pass
    finally:
        sys.stdout.write("\033[?25h\033[?1049l")


if __name__ == "__main__":
    main()
