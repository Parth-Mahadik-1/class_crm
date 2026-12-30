import secrets

# Exclude visually ambiguous characters (0, O, 1, l, I) for clean manual handover.
_UPPER = "ABCDEFGHJKLMNPQRSTUVWXYZ"
_LOWER = "abcdefghijkmnopqrstuvwxyz"
_DIGITS = "23456789"
_SYMBOLS = "!@#$%&*"
_ALL = _UPPER + _LOWER + _DIGITS + _SYMBOLS


def generate_temporary_password(length: int = 12) -> str:
    """Generate a cryptographically random temporary password using secrets."""
    if length < 10:
        length = 10

    chars = [
        secrets.choice(_UPPER),
        secrets.choice(_LOWER),
        secrets.choice(_DIGITS),
        secrets.choice(_SYMBOLS),
    ]
    chars.extend(secrets.choice(_ALL) for _ in range(length - len(chars)))

    rng = secrets.SystemRandom()
    rng.shuffle(chars)
    return "".join(chars)
