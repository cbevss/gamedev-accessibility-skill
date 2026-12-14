# Evals

`evals.json` has two parts.

- `triggers`: prompts with `should_trigger`. Positive prompts describe symptoms as developers report them; negatives are near misses that belong to a neighbouring skill, plus one unrelated request. Score a trigger as correct when the skill loads exactly for the positive prompts.
- `tasks`: realistic prompts with a `rubric` of yes/no statements checkable from the answer text. Run each task once with the skill and once without, in clean sessions with the same model. Score each rubric item as met or not met from the answer alone and compare totals per task. Rubric items reward correct content, not mention of the skill; the `flash-audit` task contains a misleading premise that a correct answer must resist.

Record the model, date and raw answers with the scores so runs can be compared.
