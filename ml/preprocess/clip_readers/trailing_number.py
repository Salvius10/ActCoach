from itertools import takewhile


def read_trailing_number(text: str) -> int:
    reversed_digits = "".join(takewhile(str.isdigit, reversed(text)))
    if not reversed_digits:
        raise ValueError(f"No number at the end of {text!r}")
    return int(reversed_digits[::-1])
