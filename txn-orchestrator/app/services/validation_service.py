from app.core.config import settings


def validate_transaction(data: dict) -> None:
    if not settings.ENABLE_VALIDATION:
        return

    gross = data.get("gross_commission")
    if not isinstance(gross, (int, float)) or gross <= 0:
        raise ValueError("gross_commission must be a positive number")

    address = data.get("address")
    if not isinstance(address, str) or not address.strip():
        raise ValueError("address is required")

    agents = data.get("agents") or []
    if not agents:
        raise ValueError("At least one agent is required")

    total_split = 0.0
    for agent in agents:
        name = agent.get("name")
        split = agent.get("split")
        if not name or not isinstance(split, (int, float)):
            raise ValueError("Each agent needs a name and numeric split")
        total_split += split

    if abs(total_split - 100) > 0.01:
        raise ValueError(f"Agent splits must sum to 100 (got {total_split})")

    referral = data.get("referral")
    if referral:
        pct = referral.get("percentage")
        if not isinstance(pct, (int, float)) or pct < 0 or pct > 100:
            raise ValueError(
                f"Referral percentage must be between 0 and 100 (got {pct})"
            )
        if not referral.get("name"):
            raise ValueError("Referral name is required")
