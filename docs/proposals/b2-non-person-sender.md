# Proposal B2: a sender identity that is not a real person

## Problem
Every test is sent from the tester's own ASU address. In a sandbox the Contact matcher adds the sandbox suffix and prefers one External_Mastered Contact for any `@asu.edu` sender, so Cases attach to the tester's real copied Contact, the handler overwrites that Contact's Email and `Last_Case_Email_Used__c`, and "single contact" and "which contact" expectations break. QA already saw it: test 27 Description was 31,562 characters instead of 31,500 because the sender matched more than one Contact. Tests 22, 23, 24A/B, 27, 28 and 39 are affected, and the tester's mailbox receives about 30 auto-responses per run.

## Options
1. **Team-owned made-up sender addresses** on a mail server the team controls (a shared mailbox or relay with several aliases, not `@asu.edu` copies of people). Contact tests use the alias; the matcher finds no real Contact, so the test creates and controls its own. Needs ASU IT to approve a sending domain or shared mailbox, and SPF/DMARC must allow it.
2. **A sandbox-only Contact convention**: test Contacts with a reserved domain (for example `@example.invalid` in the From header through a spoof-capable relay). Cheap, but still needs a relay and today that relay is one person's private server.
3. **Tier 1 direct invoke** (see `tier1-apex-direct-invoke.md`): arbitrary From, names and addresses without any mail server. Solves contact identity for tests 22 to 28 and 39, but does not prove Email Services routing.
4. Do nothing and document that Contact tests need a quiet sandbox. Keeps wrong answers.

## Recommendation
Option 3 for the contact tests (it needs no IT approval and no secret), plus option 1 for the few real-mail tests that need a spoofed From (10, 14, 23). Until then assert `Case.ContactId = {{contactId}}` (already done for 22 and 23) and run `ensure-contact` with a made-up address, and use `senderEmailAlt` with a made-up address.

## Effort
Option 3 is part of the Tier 1 harness. Option 1 is mostly an IT request (days to weeks of waiting) plus 1 day to wire a third credentials block.

## Decision needed
Whether to ask ASU IT for a team-owned sending alias, and whether contact tests move to Tier 1.
