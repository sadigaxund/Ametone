"""Names compared and split: what a source adds to a title is its subtitle, and small differences do not count."""
import re
import unicodedata

_FEAT = re.compile(r"\s*[(\[]?\b(?:feat|ft|featuring)\b\.?\s[^)\]]*[)\]]?", re.I)
_TAIL = re.compile(r"^(.+?)\s*[(\[]([^()\[\]]+)[)\]]\s*$")
_SPLIT = re.compile(r"^(.+?)(?:\s*:\s+|\s+[-–—]\s+|,\s+(?=(?:op|bwv|kv?|d|hob|rv|wwv|s|woo|no)\b\.?\s*\d))(.+)$", re.I)


def plain(s: str) -> str:
    """Typographic hyphens and apostrophes as they are typed, so a value does not stand beside its twin."""
    return str(s or "").translate({0x2010: "-", 0x2011: "-", 0x2019: "'", 0x2018: "'"})


def norm(s) -> str:
    """For comparing: no accents, no case, no punctuation, no leading "the"."""
    s = unicodedata.normalize("NFKD", str(s or "")).casefold()
    s = "".join(c for c in s if not unicodedata.combining(c)).replace("&", " and ")
    s = " ".join(re.sub(r"[^\w]+", " ", s).split())
    return s[4:] if s.startswith("the ") and len(s) > 4 else s


def split_title(name: str, mine: str = "") -> tuple:
    """A source's name as (title, subtitle); `mine` is the track's own title, which wins as the place to split."""
    name = " ".join(str(name or "").split())
    name = _FEAT.sub("", name).strip() or name
    if mine and norm(name) == norm(mine):
        return name, ""
    if mine and norm(name).startswith(norm(mine) + " "):
        for i in range(len(name), 0, -1):
            if norm(name[:i]) == norm(mine):
                rest = name[i:].strip(" :,-–—")
                return name[:i].strip(" :,-–—(["), rest.strip("()[]") if rest.count("(") + rest.count("[") <= 1 else rest
    for r in (_TAIL, _SPLIT):
        m = r.match(name)
        if m:
            return m.group(1).strip(), m.group(2).strip()
    return name, ""


def same_title(a: str, b: str) -> bool:
    """The same song by its name: equal, or one is the other with something added."""
    x, y = norm(a), norm(b)
    if not x or not y:
        return False
    return x == y or norm(split_title(a, b)[0]) == y or norm(split_title(b, a)[0]) == x


def shared(a: list, b: list) -> bool:
    """Do two lists of names have one in common? "Bach" is in "Johann Sebastian Bach"."""
    xs, ys = [set(norm(v).split()) for v in a], [set(norm(v).split()) for v in b]
    return any(x and y and (x <= y or y <= x) for x in xs for y in ys)


def title_case(s: str) -> str:
    return re.sub(r"(^|[\s\-/&])(\w)", lambda m: m.group(1) + m.group(2).upper(), str(s or ""))
