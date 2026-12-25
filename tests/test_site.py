import json
import os
import re
import unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SITE = os.path.join(ROOT, "site")
HOME = "https://rex.iliya.ai/"
PAGES = ["index.html", "releases.html", "play/index.html"]


def read(name):
    with open(os.path.join(SITE, name), encoding="utf-8") as handle:
        return handle.read()


def one(pattern, text):
    found = re.findall(pattern, text, re.S)
    return found[0] if len(found) == 1 else None


class SiteForSearchEngines(unittest.TestCase):
    def test_each_page_names_itself(self):
        for name in PAGES:
            page = read(name)
            address = one(r'<link rel="canonical" href="([^"]+)">', page)
            self.assertTrue(one(r"<title>([^<]+)</title>", page), name)
            self.assertTrue(one(r'<meta name="description" content="([^"]+)">', page), name)
            self.assertTrue(address and address.startswith(HOME), name)
            self.assertEqual(one(r'<meta property="og:url" content="([^"]+)">', page), address, name)

    def test_text_pages_have_one_main_part(self):
        for name in ["index.html", "releases.html"]:
            page = read(name)
            self.assertEqual((page.count("<main>"), page.count("</main>")), (1, 1), name)

    def test_each_colour_has_a_light_and_a_dark_value(self):
        style = read("assets/site.css")
        light = one(r"^:root \{(.*?)\n\}", style)
        dark = one(r"@media \(prefers-color-scheme: dark\) \{\s*:root \{(.*?)\}", style)
        self.assertTrue(light and dark)
        values = lambda block: dict(re.findall(r"(--[a-z-]+):\s*([^;]+);", block))
        colours = {name for name, value in values(light).items() if re.search(r"#|rgb|transparent|gradient", value)}
        self.assertGreater(len(colours), 5)
        self.assertEqual(colours, set(values(dark)))
        self.assertIn("color-scheme: light dark", light)
        for name in ["index.html", "releases.html"]:
            page = read(name)
            for scheme in ["light", "dark"]:
                self.assertEqual(page.count('media="(prefers-color-scheme: %s)"' % scheme), 1, name)

    def test_sitemap_lists_every_page(self):
        listed = re.findall(r"<loc>([^<]+)</loc>", read("sitemap.xml"))
        pages = [one(r'<link rel="canonical" href="([^"]+)">', read(name)) for name in PAGES]
        self.assertEqual(sorted(listed), sorted(pages))
        self.assertIn("Sitemap: %ssitemap.xml" % HOME, read("robots.txt"))

    def test_linked_data_is_valid(self):
        data = json.loads(one(r'<script type="application/ld\+json">(.*?)</script>', read("index.html")))
        kinds = [node["@type"] for node in data["@graph"]]
        self.assertIn("SoftwareApplication", kinds)
        self.assertIn("WebSite", kinds)

    def test_every_question_is_marked(self):
        page = read("index.html")
        questions = re.findall(r'<div class="qa"([^>]*)>(.*?)\n    </div>\n', page, re.S)
        self.assertGreater(len(questions), 0)
        for marks, body in questions:
            self.assertIn('itemtype="https://schema.org/Question"', marks, body[:60])
            self.assertEqual(len(re.findall(r'<h3 itemprop="name">', body)), 1, body[:60])
            self.assertEqual(len(re.findall(r'<p itemprop="text">', body)), 1, body[:60])
        self.assertEqual(len(questions), page.count('class="qa"'))


if __name__ == "__main__":
    unittest.main()
