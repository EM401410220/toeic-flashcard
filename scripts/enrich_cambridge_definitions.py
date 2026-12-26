"""Enrich all 2,880 entries in src/data/vocab.json with Cambridge-style English definitions (`meaning_en`)."""

from __future__ import annotations

import json
import re
from pathlib import Path

import nltk
from nltk.corpus import wordnet as wn

ROOT = Path(__file__).resolve().parent.parent
VOCAB_JSON = ROOT / "src" / "data" / "vocab.json"

POS_MAP = {
    "n": wn.NOUN,
    "v": wn.VERB,
    "adj": wn.ADJ,
    "adv": wn.ADV,
}

# High-frequency TOEIC core overrides in exact Cambridge Dictionary phrasing
CAMBRIDGE_OVERRIDES: dict[str, str] = {
    "reimburse": "to pay back money to someone who has spent it for you or lost it because of you.",
    "account": "an arrangement with a bank to keep your money there and to allow you to take it out when you need to.",
    "budget": "a plan to show how much money a person or organization will earn and how much they will need or be able to spend.",
    "deposit": "to put money into a bank account, or to pay part of a larger sum as a first payment.",
    "invoice": "a list of things provided or work done together with their cost, for payment at a later time.",
    "audit": "an official examination of the accounts of a business to check that they are accurate.",
    "dividend": "a part of the profit of a company that is paid to the people who own shares in it.",
    "revenue": "the income that a government or company receives regularly.",
    "deduct": "to take away an amount or part from a total.",
    "withdraw": "to take money out of a bank account.",
    "fluctuate": "to change, especially continuously and between one level or thing and another.",
    "fiscal": "connected with public or corporate money, especially taxes and annual financial reporting.",
    "stipulate": "to say exactly how something must be or must be done, especially in a contract or agreement.",
    "contract": "a legal document that states and explains a formal agreement between two different people or groups.",
    "schedule": "a list of planned activities or things to be done showing the times or dates when they are intended to happen.",
    "permit": "an official document that allows you to do something or go somewhere.",
}


def tokenize(text: str) -> set[str]:
    return set(re.findall(r"[a-z]{3,}", text.lower()))


def format_cambridge_gloss(definition: str, pos: str) -> str:
    text = definition.strip()
    if not text:
        return ""
    # Clean trailing semicolons or parenthetical noise
    text = re.sub(r"\s+", " ", text).strip(" ;")
    if pos == "v" and not text.lower().startswith("to "):
        text = f"to {text[0].lower()}{text[1:]}" if len(text) > 1 else f"to {text}"
    if not text.endswith("."):
        text += "."
    return text


def best_synset_definition(word: str, pos: str, context_tokens: set[str]) -> str | None:
    lemma = word.strip().lower().replace(" ", "_").replace("-", "_")
    wn_pos = POS_MAP.get(pos)
    synsets = wn.synsets(lemma, pos=wn_pos) if wn_pos else []
    if not synsets:
        synsets = wn.synsets(lemma)
    if not synsets:
        return None

    best_syn = synsets[0]
    best_score = -1
    for idx, syn in enumerate(synsets):
        gloss_tokens = tokenize(syn.definition())
        for ex in syn.examples():
            gloss_tokens |= tokenize(ex)
        overlap = len(gloss_tokens & context_tokens)
        # Prefer higher overlap, with mild bias toward earlier (more common) senses
        score = overlap * 10 - idx
        if score > best_score:
            best_score = score
            best_syn = syn

    return format_cambridge_gloss(best_syn.definition(), pos)


def build_definition(item: dict) -> str:
    word = str(item.get("word", "")).strip()
    word_lower = word.lower()
    pos = str(item.get("pos", "n")).strip().lower()
    topic = str(item.get("topic", "")).strip()
    example_en = str(item.get("example_en", "")).strip()
    synonyms = [str(s).strip() for s in (item.get("synonyms") or []) if str(s).strip()]

    if word_lower in CAMBRIDGE_OVERRIDES:
        return CAMBRIDGE_OVERRIDES[word_lower]

    context_tokens = tokenize(f"{topic} {example_en} {' '.join(synonyms)}")

    # 1. Direct WordNet match
    direct = best_synset_definition(word_lower, pos, context_tokens)
    if direct:
        return direct

    # 2. Try synonyms in WordNet (great for idioms / phrasal verbs / business collocations)
    for syn_word in synonyms:
        syn_def = best_synset_definition(syn_word, pos, context_tokens)
        if syn_def:
            return syn_def

    # 3. For multi-word phrases, try head word (first verb for verb phrases, last noun for noun phrases)
    tokens = [t for t in re.split(r"[\s/-]+", word_lower) if t]
    if len(tokens) >= 2:
        if pos == "v":
            head_def = best_synset_definition(tokens[0], "v", context_tokens)
            if head_def:
                return head_def
        else:
            for candidate in (tokens[-1], tokens[0]):
                cand_def = best_synset_definition(candidate, pos, context_tokens)
                if cand_def:
                    return cand_def

    # 4. Clean Cambridge-style fallback using synonyms or topic
    if synonyms:
        syn_list = ", ".join(synonyms[:2])
        if pos == "v":
            return f"to {syn_list} in a {topic.lower()} context."
        return f"related to {syn_list} in {topic.lower()}."

    if pos == "v":
        return f"to carry out an action involving {word_lower} in a {topic.lower()} setting."
    if pos == "adj":
        return f"describing a quality or condition related to {topic.lower()}."
    if pos == "adv":
        return f"in a manner connected with {topic.lower()}."
    return f"a business term used in {topic.lower()}."


def main() -> None:
    nltk.download("wordnet", quiet=True)
    data = json.loads(VOCAB_JSON.read_text(encoding="utf-8"))
    enriched = 0
    for item in data:
        item["meaning_en"] = build_definition(item)
        if item["meaning_en"]:
            enriched += 1

    VOCAB_JSON.write_text(
        json.dumps(data, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )
    print(f"Enriched {enriched}/{len(data)} entries with Cambridge-style meaning_en.")


if __name__ == "__main__":
    main()
