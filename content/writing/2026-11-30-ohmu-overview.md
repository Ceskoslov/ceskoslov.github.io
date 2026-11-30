+++
title = "Ohmu, Overview "
date = 2026-11-30
description = "Local-First Wiki for Source-Grounded Writing."
draft = false

[taxonomies]
tags = ["Techs"]

[extra]
language = "en"
+++

Suppose you keep two editions of a field manual and a page of your own notes. A recommendation changes between editions. You want to find the original wording, explain what changed, and leave the next reader a link to the passage. Ohmu is a local-first wiki engine written in Rust for this kind of work. It keeps the source material, the pages you edit, and the model’s proposed edits distinct throughout that process.

## What lives in a wiki

Published pages are ordinary Markdown files under `pages/`. You can open one in your editor, change a heading, or add a link. Ohmu reads those files as the authoritative page content. Markdown links and `[[wikilinks]]` connect pages by ID, title, or alias. The `neighbors` command shows which pages link to a topic, and `lint` finds broken links, ambiguous names, and orphan pages.

Importing a document serves a different purpose. Ohmu accepts local Markdown, HTML, and text-based PDFs, as well as individual public HTTP(S) resources. It retains the original bytes and records the text extracted by the parser. Import a revised manual from the same location and the earlier revision remains available. A citation identifies a revision, an extracted artifact, and a byte range. For PDFs it also identifies the physical page, so a reader can check a quotation even after the manual changes. Scanned pages require a separate OCR step.

## Finding a passage

These commands create a wiki, import a manual from the current directory, and search its text. The initialization path must be new.

```sh
ohmu init ./field-wiki --name "Field notes"
ohmu ingest ./manual.pdf --wiki ./field-wiki
ohmu reindex --wiki ./field-wiki
ohmu search "inspection interval" --collection sources --wiki ./field-wiki
```

By default, search covers published wiki sections. Selecting `sources` searches imported documents, including historical revisions. Tantivy ranks lexical matches with BM25, giving more weight to titles and headings than to body text. Jieba segments Chinese text during both indexing and querying. This design needs no embedding model or vector database. The choice matters when phrasing differs between editions, since a paraphrase with no shared search terms can be hard to find.

The index is disposable. After an external edit or a new import, search detects that the index is stale and asks for a reindex. That keeps a deleted paragraph from resurfacing as current evidence.

## Asking a question and compiling a page

With a model provider configured, `ask` can use the retrieved passages to answer a question such as “How did the inspection interval change?” It distinguishes cited facts from synthesis and can flag conflicting passages or missing evidence. Both `ask` and `compile` work from a frozen snapshot, so successive lookups within one workflow see the same material.

Use `compile` when the explanation belongs in the wiki. It produces a draft you can inspect with `diff <digest>`. Ohmu checks that quoted text matches the cited source bytes. The reviewer still has to decide whether the passage supports the claim. For the field manual, a quotation might give the right interval but apply only to equipment used outdoors.

Ohmu owns the documents, retrieval, and draft. Its companion project, Nausicaa, runs the agent loop, enforces tool permissions, handles cancellation, and records tool results. Importing, reading, and searching local documents work independently of a model provider.

## Publishing and keeping the wiki

Once the diff reads correctly, `apply <digest>` publishes the reviewed draft. Ohmu checks the expected page revisions so that a draft cannot silently replace an edit made during review. A journal records the old and new contents before a multi-page update begins. After an interruption, the operation can finish or roll back. An unexpected hand edit is preserved for someone to resolve.

For a long-lived wiki, `snapshot` preserves a version for later reading. A backup also retains source history, drafts, and operation records. After a restore, Ohmu can rebuild the search index from the preserved material. That leaves the next reader with both the explanation of the changed interval and the edition and passage on which it depends.

[Ohmu source code and CLI guide](https://github.com/Ceskoslov/Ohmu)
