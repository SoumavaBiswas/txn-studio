import json
import logging
import re

from anthropic import AsyncAnthropic

from app.core.config import settings

logger = logging.getLogger(__name__)

client = AsyncAnthropic(api_key=settings.ANTHROPIC_API_KEY)

EXTRACT_SYSTEM_PROMPT = (
    "Extract to JSON: {gross_commission, agents:[{name,split}], "
    "referral:{name,percentage}|null, address}. "
    "Record values EXACTLY as stated by the user. Do NOT normalize, clamp, "
    "or rebalance. If the user says splits 70/40, output 70 and 40. "
    "If the user says referral 110%, output 110. The validator will reject "
    "invalid inputs. Use 'me' for self. "
    "Output raw minified JSON. No prose. No code fence."
)

UPDATE_SYSTEM_PROMPT = (
    "Apply the user's edit to the transaction JSON. Preserve unspecified fields. "
    "Record values EXACTLY as stated. Do NOT normalize, clamp, or rebalance "
    "splits or percentages — the validator will reject invalid inputs. "
    "Use null when removing referral. "
    "Output the full updated JSON, raw and minified. No prose. No fence."
)

_FENCE_RE = re.compile(r"```(?:json)?\s*(.*?)\s*```", re.DOTALL)


def _extract_json(text: str) -> dict:
    text = text.strip()
    m = _FENCE_RE.search(text)
    if m:
        text = m.group(1).strip()
    return json.loads(text)


async def _call(system: str, user: str) -> dict:
    response = await client.messages.create(
        model=settings.ANTHROPIC_MODEL,
        max_tokens=settings.LLM_MAX_TOKENS,
        temperature=settings.LLM_TEMPERATURE,
        system=system,
        messages=[{"role": "user", "content": user}],
    )
    usage = response.usage
    logger.info(
        "LLM tokens — input=%s output=%s model=%s",
        usage.input_tokens,
        usage.output_tokens,
        settings.ANTHROPIC_MODEL,
    )
    raw = response.content[0].text
    try:
        return _extract_json(raw)
    except json.JSONDecodeError as e:
        raise ValueError(f"LLM returned non-JSON: {raw[:200]}") from e


async def parse_text_to_json(user_input: str) -> dict:
    if not user_input or not user_input.strip():
        raise ValueError("Prompt text is empty")
    return await _call(EXTRACT_SYSTEM_PROMPT, user_input)


async def apply_edit(current: dict, edit: str) -> dict:
    if not edit or not edit.strip():
        raise ValueError("Edit instruction is empty")
    payload = (
        f"Current: {json.dumps(current, separators=(',', ':'))}\n"
        f"Edit: {edit.strip()}"
    )
    return await _call(UPDATE_SYSTEM_PROMPT, payload)
