import hashlib
from typing import List, Dict, Any

def stratified_sample_questions(
    interactions: List[Dict[str, Any]], 
    target_count: int, 
    seed_key: str
) -> List[Dict[str, Any]]:
    """
    Slot-Aware Stratified Timeline Sampling Engine:
    - Groups questions by their Checkpoint Slot (or timeline proximity windows).
    - Deterministically picks exactly 1 question per checkpoint slot for each student using seed_key.
    
    Guarantees:
    - Each student receives 1 randomized question variant per milestone checkpoint.
    - Exactly 1 question is delivered at each checkpoint slot.
    - Deterministic: The same student will ALWAYS get the exact same questions on refresh.
    - Different students receive different question variants from each slot's pool.
    """
    if not interactions or target_count <= 0:
        return []

    # Sort interactions chronologically by timestamp_ms, tie-break by ID
    sorted_items = sorted(
        interactions, 
        key=lambda x: (x.get("timestamp_ms", 0), x.get("id", 0))
    )

    # 1. Group questions by explicit checkpoint_slot if available
    slots_map: Dict[Any, List[Dict[str, Any]]] = {}
    has_explicit_slots = False

    for item in sorted_items:
        cfg = item.get("config_json") or {}
        slot = item.get("checkpoint_slot") or cfg.get("checkpoint_slot")
        if slot is not None:
            has_explicit_slots = True
            slots_map.setdefault(slot, []).append(item)

    # 2. If no explicit slot metadata, cluster questions with timestamps within 30 seconds into slots
    if not has_explicit_slots:
        slot_idx = 1
        for item in sorted_items:
            placed = False
            for s_key, s_items in slots_map.items():
                if abs(s_items[0].get("timestamp_ms", 0) - item.get("timestamp_ms", 0)) <= 30000:
                    s_items.append(item)
                    placed = True
                    break
            if not placed:
                slots_map[slot_idx] = [item]
                slot_idx += 1

    # Sort the slot groups by their earliest timestamp
    sorted_slots = sorted(slots_map.values(), key=lambda s: min(i.get("timestamp_ms", 0) for i in s))

    # Pick exactly 1 question variant from each slot group deterministically
    sampled: List[Dict[str, Any]] = []
    for slot_idx, slot_group in enumerate(sorted_slots):
        slot_seed = f"{seed_key}_slot_{slot_idx}"
        hash_val = int(hashlib.md5(slot_seed.encode("utf-8")).hexdigest(), 16)
        chosen_item = slot_group[hash_val % len(slot_group)]
        sampled.append(chosen_item)

    if target_count > 0 and len(sampled) > target_count:
        return sampled[:target_count]

    return sampled


def filter_and_sample_student_interactions(
    interactions: List[Dict[str, Any]],
    randomize_pool: bool,
    questions_per_student: int,
    user_id: int,
    lecture_id: int,
) -> List[Dict[str, Any]]:
    """Filters out inactive interactions and applies deterministic per-student slot sampling when enabled."""
    active_items = [item for item in interactions if item.get("status", "active") == "active"]
    if not randomize_pool:
        return active_items

    target_count = questions_per_student or 5
    seed = f"user_{user_id}_lec_{lecture_id}"
    return stratified_sample_questions(active_items, target_count, seed)
