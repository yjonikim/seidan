"""golden/tools/edges.py: how far seidan's own astronomy library may sit from the Swiss Ephemeris, in arcseconds, by era.
golden/tolerances.json holds the numbers and says how they were measured; tests-golden.js reads the same file. A sign, house
or star closer to an edge than this cannot be called either way, so the key marks it."""
import json
import os

from ref_astro import cal

TOL = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "tolerances.json"), encoding="utf8"))


def room(jd, body):
    """allowed difference in arcseconds for a body at an instant"""
    year = cal(jd)[0]
    for era in TOL["longitude"]:
        if era["from"] <= year <= era["to"]:
            return era[body]
    raise ValueError(year)
