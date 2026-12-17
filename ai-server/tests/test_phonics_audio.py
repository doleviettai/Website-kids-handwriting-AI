"""Signal guarantees; test tones stay in memory and are never shipped as assets."""
import sys
import unittest
from pathlib import Path
import numpy as np
sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "tools"))
from phonics_audio import SAMPLE_RATE, LEAD, TAIL, compose, decode, encode, encode_wave, metrics, prepare


class PhonicsAudioTests(unittest.TestCase):
    def voice(self, seconds=.3):
        return (np.sin(np.arange(round(SAMPLE_RATE * seconds)) * .08) * .3).astype("float32")

    def test_codec_noise_spikes_do_not_extend_the_word_or_the_gap(self):
        voice = self.voice()
        source = np.concatenate([np.zeros(4000), voice, np.zeros(40000)]).astype("float32")
        source[4000 + len(voice) + 5000::1000] = .0005
        processed, audit = prepare(source)
        self.assertLess(len(processed) / SAMPLE_RATE, .6)
        self.assertLess(audit["retainedSourceEnd"], 4000 + len(voice) + 4000)
        self.assertEqual(metrics(decode(encode(processed)))["clippedSamples"], 0)

    def test_preserves_entire_provider_word_ending_even_if_it_is_quiet(self):
        voice = self.voice()
        quiet_tail = self.voice(.15) * .0003
        source = np.concatenate([np.zeros(4000), voice, quiet_tail, np.zeros(10000)]).astype("float32")
        provider_end = (4000 + len(voice) + len(quiet_tail)) / SAMPLE_RATE
        _, audit = prepare(source, provider_end)
        self.assertGreaterEqual(audit["retainedSourceEnd"], round((provider_end + TAIL) * SAMPLE_RATE))
        self.assertLessEqual(audit["retainedSourceStart"], 4000)

    def test_audible_gaps_are_short_and_no_speech_is_overlapped(self):
        segment, _ = prepare(np.concatenate([np.zeros(2000), self.voice(), np.zeros(4000)]).astype("float32"))
        joined, cues = compose([segment, segment, segment], [.2, .2])
        for i in range(2):
            end = cues[i]["endSeconds"] - metrics(segment)["trailingSilenceSeconds"]
            start = cues[i + 1]["startSeconds"] + metrics(segment)["leadingSilenceSeconds"]
            self.assertAlmostEqual(start - end, .2, places=4)
            self.assertGreaterEqual(cues[i + 1]["startSeconds"], cues[i]["endSeconds"])
        self.assertEqual(metrics(decode(encode(joined)))["clippedSamples"], 0)

    def test_short_boundary_guards_keep_every_source_sample(self):
        source = self.voice()
        processed, audit = prepare(source)
        start = audit["addedLeadingSamples"]
        np.testing.assert_allclose(processed[start:start + len(source)], source * 2., atol=1e-7)
        self.assertLessEqual(audit["addedLeadingSamples"], round(LEAD * SAMPLE_RATE))
        self.assertLessEqual(audit["addedTrailingSamples"], round(TAIL * SAMPLE_RATE))

    def test_cache_keys_keep_tones_and_normalize_only_unicode_composition(self):
        from generate_phonics_audio import asset_key, WORD_RATE
        self.assertNotEqual(asset_key("mẹ", WORD_RATE), asset_key("me", WORD_RATE))
        self.assertEqual(asset_key("mẹ", WORD_RATE), asset_key("me\u0323", WORD_RATE))

    def test_pcm_render_keeps_waveform_without_lossy_reencoding(self):
        signal, _ = prepare(np.concatenate([np.zeros(1000), self.voice(), np.zeros(3000)]).astype("float32"))
        actual = decode(encode_wave(signal))
        self.assertEqual(len(actual), len(signal))
        np.testing.assert_allclose(actual, signal, atol=1 / 32768 + .000001)

    def test_empty_silent_and_invalid_sequences_fail(self):
        with self.assertRaises(ValueError):
            prepare(np.zeros(SAMPLE_RATE, dtype="float32"))
        with self.assertRaises(ValueError):
            compose([], [])
        with self.assertRaises(ValueError):
            compose([self.voice()], [.2])


if __name__ == "__main__":
    unittest.main()
