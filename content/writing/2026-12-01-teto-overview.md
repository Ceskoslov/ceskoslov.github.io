+++
title = "How Teto Evaluates an Agent Run"
date = 2026-12-01
description = "Two worked examples show how Teto verifies an agent’s output, scores saved evidence offline, and catches regressions that an average can hide."
draft = false

[taxonomies]
tags = ["Techs"]

[extra]
language = "en"
+++

Ask an agent to uppercase a file containing `café`. It reports one read, one write, and a successful run. You open the file and find `CAFE`. The tool counts match, the output is missing its accent, and the agent claimed success anyway. When you change the prompt or switch models, you may want to know which of those outcomes changed.

Teto is a Python tool for evaluating agent runs. It can execute a predefined test suite or read evidence saved by another system. It keeps the run record, score report, and release decision in separate files. Once you have the run record, you can score another metric or try a different release threshold without running the agent again.

## What a file conversion leaves behind

Teto’s `uppercase-smoke-v1` suite has two cases. One starts with `hello`, the other with `café`. Each runs twice, starting from the original file in a fresh working directory. The suite specifies the prompt, input file, output path, and expected UTF-8 text, down to the trailing newline. Before starting, Teto checks the harness script’s SHA-256 digest, the operating system, the machine architecture, and the Python patch version.

The harness writes `result.txt` and separately reports whether it succeeded, how many tool calls it made, and what the run cost. Teto hashes the file the harness actually wrote. When scoring offline, `verified_success` compares that digest with the digest of the expected text. The `no_false_completion` check flags a success claim when the file fails verification. The `tool_expectations` check compares the reported counts with the suite’s expectations. In the missing-accent example, the first two checks fail and the third passes.

To reproduce the evaluation on Linux x86-64, run these commands from the Teto checkout.

```sh
uv sync --locked --python 3.13.12
out=$(mktemp -d)
uv run --locked teto run --require-mode offline --input examples/scripted-suite.json \
  --harness examples/scripted-harness.py --artifact-id scripted-smoke --output "$out/run.json"
uv run --locked teto score suite-run --input "$out/run.json" \
  --suite examples/scripted-suite.json --output "$out/score.json"
uv run --locked teto gate --input "$out/run.json" --suite examples/scripted-suite.json \
  --policy examples/scripted-policy.json --output "$out/gate.json"
```

In the run for this article, all four trials completed, all four output files matched, and each trial reported the expected tool counts. The example policy requires all three checks to pass on every trial, so it recommended `release`. It recorded latency and cost for observation. The harness calls Python’s `upper()` directly, which makes this a repeatable test of the path from file verification to a release decision. Comparing model performance would require model runs on representative tasks. [Example suite and harness](https://github.com/Ceskoslov/Teto/tree/main/examples)

## How a verified quote can still miss half the sources

Ohmu is a local wiki that answers questions with citations. For each evaluation case, it exports the answer, the cited sources, and its own acceptance decision. Teto checks that the original annotations match the digest and case IDs in the export. It then compares the cited source IDs with the expected ones to calculate source recall. The three synthetic cases bundled with Teto show why those checks have different denominators. [Ohmu overview](@/writing/2026-11-30-ohmu-overview.md)

| Case | Saved evidence | Score |
| --- | --- | --- |
| Which documents cover returns and exchanges? | The annotations name two policies. The answer quotes only the returns policy, and Ohmu verifies the quote. | Quote verification passes. Expected-source recall is 1/2. |
| What is the policy for a product the wiki never mentions? | The annotations call for abstention. Ohmu accepts the abstention, which contains no quotes. | Abstention passes. Quote verification is `unscored`. |
| What is the deadline for returns? | Ohmu rejects the answer during acceptance checks. | Host acceptance fails. Metrics that require an accepted answer are `unscored`. |

The report gives host acceptance as 2/3 and quote verification as 1/1. Only the first case supplied a quote to check. Its passing score tells us that Ohmu verified the quoted text against the source. Whether the passage supports the answer’s claim takes a separate judgment. Source recall already tells us something concrete about the omission: the question asked about exchanges too, and the answer never cited that policy. [Ohmu example evidence and annotations](https://github.com/Ceskoslov/Teto/tree/main/examples)

## When a result should block a release

Suppose the old file converter passes only the ASCII case and its replacement passes only the accented case. Both score 50%. Anyone relying on ASCII conversion still gets a regression.

Teto’s `compare` command pairs two Agent Run records from the same suite by case ID and checks that each pair has the same fixture digest. Under the default `agent-regression-v1` policy, a previously verified case that fails in the candidate triggers a `hold`. A false claim of completion on any candidate case also triggers a `hold`. The report identifies the failed checks so the reader can trace the decision back to the case.

With a single run, `gate` can apply a standalone policy, as in the file conversion example. A rule can cover a subset of cases, such as those tagged `unicode`. For a measure such as latency, a policy can cap the 95th percentile and specify how many scored trials, distinct cases, and what fraction of trials it needs for that judgment. Repeating one case a hundred times still covers one case. If the policy requires two distinct cases, even a hundred fast trials leave the release on hold.

When I read a Teto report, I start with the case that failed, check how many trials contributed to its metric, and then look at the rule behind the release decision. A file that lost its accent points back to the converter. A verified quote with half the expected sources points back to the answer. A latency gate with too few distinct cases points back to the suite. [Teto source code and evaluation guide](https://github.com/Ceskoslov/Teto)
