import json
import requests
import pandas as pd
from pathlib import Path
from typing import Literal

from models.vocab import BaseVocabRecord, VerbRecord, NounRecord, AdjectiveRecord, AdverbRecord

CSV_SRC_URL: str = "https://cdn.jsdelivr.net/gh/evanclan/OpenJLPT@main/data/csv/"
JSON_SRC_URL: str = "https://cdn.jsdelivr.net/gh/evanclan/OpenJLPT@main/data/json/vocab/"
DATA_DIR: Path = Path("data")

def convert_record(openjlpt_record: dict) -> list[BaseVocabRecord]:
    """
    Extracts required information in a single vocab record from openjlpt into one or more BaseVocabRecords
    """

    pos_list = openjlpt_record["pos"] # .split(sep="; ")
    valid_records = []
    
    verb_types = VerbRecord.filter_pos(pos_list)
    for verb_class in verb_types:
        valid_records.append(VerbRecord.create_from(openjlpt_record, verb_class))

    noun_types = NounRecord.filter_pos(pos_list)
    if noun_types: # the same noun may be able to play the role of different noun types
        valid_records.append(NounRecord.create_from(openjlpt_record, noun_types))
    
    adj_types = AdjectiveRecord.filter_pos(pos_list)
    for adj_class in adj_types:
        valid_records.append(AdjectiveRecord.create_from(openjlpt_record, adj_class))

    adv_types = AdverbRecord.filter_pos(pos_list)
    for adv_class in adv_types:
        valid_records.append(AdverbRecord.create_from(openjlpt_record, adv_class))

    return valid_records

def process_vocabs_from_list(openjlpt_vocabs: list[dict]) -> list[BaseVocabRecord]:
    """
    Extracts all openjlpt vocab records at the specified level
    and converts them to a list of BaseVocabRecords after extracting the required information
    """
    processed_vocabs = []
    for openjlpt_record in openjlpt_vocabs:
        luckybenkyou_records = convert_record(openjlpt_record)
        processed_vocabs.extend(luckybenkyou_records)
    return processed_vocabs

def save_records(vocab_records: list[BaseVocabRecord], level: str):
    """
    Saves the records in the provided json file path
    """
    out_file = DATA_DIR / f"vocab-{level.lower()}.json"
    vocab_json = json.dumps(
        list(map(lambda vr: vr.model_dump(), vocab_records)),
        ensure_ascii=False,
        indent=2
    )
    out_file.write_text(vocab_json)

def read_records_from_csv(level: str) -> list[dict]:
    df = pd.read_csv(CSV_SRC_URL + f"vocab-{level.lower()}.csv", keep_default_na=False)
    return df.to_dict(orient="records")

def read_records_from_json(level: str) -> list[dict]:
    response = requests.get(JSON_SRC_URL + f"{level.lower()}.json")
    return response.json()

def process_vocabs(levels:list[str]=["N5",]):
    """
    Reads the relevant vocab records from openjlpt, 
    and saves them in new json files in the format required by LuckyBenkyou
    """
    DATA_DIR.mkdir(exist_ok="True")
    
    for level in levels:
        in_data = read_records_from_json(level)
        out_data = process_vocabs_from_list(in_data)
        save_records(out_data, level)

if __name__ == "__main__":
    process_vocabs()
    
        
        
            
