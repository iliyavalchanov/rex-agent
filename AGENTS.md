# Working on rex-agent

## A way to use Rex, and automatic

rex-agent is a way to use Rex that gets the most use out of Rex. Build each feature on what Rex has: its sessions, tabs, panes, sidebar and the states of programs.

Everything in rex-agent happens automatically. Do not give the user a step to do by hand, such as a key or a command that sorts, names, moves or starts something, when rex-agent can do that step itself.

## As few things on the screen as possible

The list is useful because it shows little. Before you add a text, a mark or a button, ask if the user needs it at every look. If not, show it only on demand, such as under the pointer or after a key, or leave it out.

## Claude Code and Codex are equal

Everything that rex-agent does for Claude Code, it must also do for Codex. A feature is finished only when it works in both.

- Build both sides in the same pull request: the command, the list, the input, the marks, the history, the limits, the skill, the installer and the uninstaller.
- Test both sides. `tests/fakes.py` holds the fake sessions of each agent.
- Codex has no equal for some parts of Claude Code. It cannot draw a clickable list above its prompt, for example. Then build the closest result that the user can get, such as a Rex pane above Codex. Do not skip Codex in silence.
- When no close result is possible, tell the user before you build the Claude Code side. Write the difference in `README.md`, with the reason.
- Check what Codex can do in its current version and documentation. It changes often, so do not answer from memory or from an old note.
- Codex runs a new or changed hook only after the user trusts it. Each feature that uses a Codex hook needs a result without the hook too.
- Name both agents in texts that the user sees. Write "Claude Code" alone only where the text is about Claude Code alone.

`README.md` says under "How it works" where the two differ. Keep that text correct.

## The site

`site/` is rex.iliya.ai. A merge to `main` publishes it. A pull request that changes what the user can see or do also changes these files:

- `site/llms.txt`: the facts for AI agents. Keep its version and date correct, and the reasons not to use rex-agent.
- `site/releases.html`: one entry for each feature release, in plain words. Small fixes go in the `fixes` line of that version.
- `site/index.html` and `README.md`: when the feature is new or works in another way.

Search engines and AI agents read the site too. `tests/test_site.py` checks these rules:

- Each page has a title, a description and a `canonical` address, and `site/sitemap.xml` lists it. A new page needs all four.
- A question in `site/index.html` carries the `itemprop` marks of the questions around it. Search engines read the visible text, so do not type a question a second time.
- The linked data in the head of `site/index.html` says what rex-agent is, what it needs and who made it. Change it when one of those facts changes. It holds no version number.
- The site follows the light or dark setting of the system. A colour that differs between the two is a variable at the top of `site/assets/site.css`, with a light and a dark value. Check new text in both: small grey text needs a contrast of 4.5 to 1.

The windows on the home page are text in `site/index.html`, so they stay sharp and follow the theme. They show the real list with made-up agents. When the list, its marks or its keys change, change them too.

`demo/record.py FOLDER` takes the pictures in a Rex session with made-up agents, and `demo/build.sh FOLDER` makes the files in `site/assets` from them. Look at every picture before you publish it: the Rex window also holds the names of real sessions.

## Tests

`/usr/bin/python3 tests/run.py` runs all tests in 6 to 12 processes, one for each core, in about 1 minute on a Mac with 12 cores or more. `/usr/bin/python3 -m unittest discover -s tests` runs them one by one and takes about 10 minutes, so use it only with `-k NAME` for a few tests.

GitHub runs the tests for a pull request not after a merge. The release run skips them when a pull request passed them with exactly the same files, and else runs them again. So bring `main` into the branch before the last test run of a pull request.

`claude plugin test skill` runs the tests of the list inside Claude Code, in `skill/tests`. Run it when you change `skill/hooks/register.tsx`.

## Releases

When the user says "ship", that includes the public release. Do not ask again. After the merge, finish these steps before you say that it is done:

1. Start `release.yml` by hand on `main`. A merge does not start it.
2. Check that the run passed and that the new version is the latest release.
3. Run `rex-agent update` on the user's Mac.
4. Check that `rex-agent --version` prints the new version, and that an open list shows the change.

A change that keeps the version number, such as one in the site, the tests or these rules, has nothing to release. Merge it and skip these steps.
