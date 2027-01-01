"""Word times for voiceover files, from a faster-whisper model that is already on this machine.

Usage: python3 transcribe.py <model-folder> <tutorial-dir>
Needs audio-manifest.json. Writes audio-transcript.json, which align-audio.mjs reads.
Installs and downloads nothing. The transcript is used for timing only, never as subtitle text.
"""
import json
import sys
from pathlib import Path

if len(sys.argv) != 3:
    sys.exit("usage: python3 transcribe.py <model-folder> <tutorial-dir>")
model_dir, tutorial = Path(sys.argv[1]), Path(sys.argv[2])
if not (model_dir / "model.bin").is_file():
    sys.exit(f"Error: no model.bin in {model_dir}")
try:
    from faster_whisper import WhisperModel
except ImportError:
    sys.exit("Error: faster-whisper is not installed. Run align-audio.mjs without a transcript instead.")

manifest = json.loads((tutorial / "audio-manifest.json").read_text(encoding="utf8"))
model = WhisperModel(str(model_dir), device="cpu", compute_type="int8", local_files_only=True)
files = []
for entry in manifest["files"]:
    audio = tutorial / "audio" / entry["file"]
    # Each window on its own: one misheard sentence cannot spoil the next.
    parts, _ = model.transcribe(str(audio), language="fa", word_timestamps=True, condition_on_previous_text=False)
    words = [
        {"start_ms": round(w.start * 1000), "end_ms": round(w.end * 1000), "text": w.word.strip()}
        for part in parts
        for w in part.words
    ]
    files.append({"file": entry["file"], "size": audio.stat().st_size, "words": words})
    print(f"{entry['file']}: {len(words)} words")

out = tutorial / "audio-transcript.json"
out.write_text(json.dumps({"files": files}, ensure_ascii=False, indent=1), encoding="utf8")
print(f"-> {out}")
