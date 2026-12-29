---
name: clarify-requirements
description: Resolve behavior-changing uncertainty using repository evidence before asking stakeholders.
---

Before editing implementation code:

1. Read the task, relevant source, existing tests, documentation and conventions.
2. Separate explicit requirements, repository-resolvable requirements, and unresolved business decisions.
3. Resolve questions from authoritative repository evidence when possible.
4. Ask the stakeholder only if an unresolved decision changes externally observable behavior,
   materially affects correctness, or is necessary to complete the task. Prefer one focused
   question per decision. Include a concise description of the alternatives where helpful.
5. Do not ask about implementation details already decided by the repository or choices that
   can safely follow established conventions. If nothing consequential is open, proceed.
6. Record confirmed answers and their source, implement the behavior, and test it.
   If the available answers are insufficient, disclose the remaining uncertainty honestly.
