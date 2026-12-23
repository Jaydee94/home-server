"""python3 -m unittest discover -s argocd/apps/media/tests"""
import sys
import unittest
from pathlib import Path
from unittest import mock

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "files"))
import exporter  # noqa: E402

PREFIX = "media_exporter_scrape_success"


def success_lines(app, failing):
  """Success samples of one app; URLs containing `failing` raise a timeout."""
  def http_json(url, headers=None):
    if failing and failing in url:
      raise OSError("timeout")
    return [] if url.endswith(("/series", "/movie", "/indexer")) else {}

  lines = []
  with mock.patch.object(exporter, "http_json", http_json):
    if app == "sabnzbd":
      exporter.sabnzbd_metrics(lines, "http://x", "key")
    else:
      exporter.arr_metrics(lines, app, "http://x", "key")
  return [line for line in lines if line.startswith(PREFIX)]


class ScrapeSuccess(unittest.TestCase):
  def test_one_sample_per_app(self):
    second_call = {"sonarr": "/series", "radarr": "/movie", "prowlarr": "/indexer", "sabnzbd": "/api"}
    for app, url in second_call.items():
      with self.subTest(app=app):
        self.assertEqual(success_lines(app, None), [f'{PREFIX}{{app="{app}"}} 1'])
        self.assertEqual(success_lines(app, url), [f'{PREFIX}{{app="{app}"}} 0'])


if __name__ == "__main__":
  unittest.main()
