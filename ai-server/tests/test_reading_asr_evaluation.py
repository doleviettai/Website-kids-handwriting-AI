"""Algorithm checks only; these examples are not model accuracy measurements."""
import sys
import tempfile
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "tools"))
from evaluate_reading_asr import normalize, edit_distance, metrics, dataset

class ReadingEvaluationTests(unittest.TestCase):
    def test_diacritics_and_normalization(self):
        self.assertEqual(normalize("  ME\u0300O! "), "m\u00e8o")
        self.assertNotEqual(normalize("meo"), normalize("m\u00e8o"))
    def test_weighted_wer_uses_reference_length_and_can_exceed_one(self):
        result = metrics([{"reference":"a b c d","transcript":"a b d"},{"reference":"a","transcript":"a b c"}])
        self.assertEqual(result["editErrors"],3)
        self.assertEqual(result["wer"],3/5)
        self.assertEqual(result["sentenceMatchRate"],0)
        self.assertEqual(metrics([{"reference":"a","transcript":"b c d"}])["wer"],3)
    def test_exact_match_and_empty_transcript(self):
        self.assertEqual(metrics([{"reference":"A!","transcript":"a"}])["sentenceMatchRate"],1)
        self.assertEqual(metrics([{"reference":"a b","transcript":""}])["wer"],1)
        with self.assertRaises(ValueError): metrics([])
        with self.assertRaises(ValueError): metrics([{"reference":"...","transcript":"a"}])
    def test_edit_distance(self):
        self.assertEqual(edit_distance(["a","b"],["a","c","d"]),2)
    def test_manifest_rejects_missing_escape_and_duplicate_files(self):
        with tempfile.TemporaryDirectory() as folder:
            root=Path(folder); manifest=root/"references.jsonl"; (root/"a.wav").write_bytes(b"algorithm-only")
            manifest.write_text('{"audio":"missing.wav","text":"a"}',encoding="utf8")
            with self.assertRaises(ValueError): dataset(root,manifest)
            manifest.write_text('{"audio":"../outside.wav","text":"a"}',encoding="utf8")
            with self.assertRaises(ValueError): dataset(root,manifest)
            manifest.write_text('{"audio":"a.wav","text":"a"}\n{"audio":"a.wav","text":"a"}',encoding="utf8")
            with self.assertRaises(ValueError): dataset(root,manifest)
if __name__ == "__main__": unittest.main()
