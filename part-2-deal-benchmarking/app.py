# Deal benchmarking tool - v2
# quick app so the team can see where a deal sits vs the book. run: python app.py
import json
import os

import pandas as pd
from flask import Flask, jsonify, render_template, request

app = Flask(__name__)

df = pd.read_csv("data/benchmark.csv")

METRICS = ["leverage", "ltv", "ev_ebitda", "mark", "gross_irr", "gross_moc", "margin_bps", "all_in_bps", "yield", "oid"]
FILTERS = ["fund", "sector", "country", "security_type", "covenant", "risk_category"]


def filtered(d, args):
    for f in FILTERS:
        v = args.get(f)
        if v:
            if f == "risk_category":
                d = d[d[f] == int(v)]
            else:
                d = d[d[f] == v]
    return d


@app.route("/")
def index():
    opts = {f: sorted(df[f].dropna().unique().tolist()) for f in FILTERS}
    return render_template("index.html", metrics=METRICS, opts=opts)


@app.route("/api/benchmark")
def api_benchmark():
    metric = request.args.get("metric", "leverage")
    d = filtered(df, request.args)
    g = d.groupby("quarter")[metric]
    out = pd.DataFrame({"n": g.count(), "p25": g.quantile(0.25), "p50": g.quantile(0.5), "p75": g.quantile(0.75)})
    out = out[out["n"] >= 3]
    return jsonify({"quarters": out.index.tolist(), "n": out["n"].tolist(), "p25": out["p25"].round(3).tolist(),
                    "p50": out["p50"].round(3).tolist(), "p75": out["p75"].round(3).tolist(),
                    "deals": int(d["deal_id"].nunique())})


def score_row(row):
    # compare against the same sector, recent quarters
    cohort = df[(df["sector"] == row["sector"]) & (df["quarter"] >= "2025-09-30")]
    res = []
    for m in METRICS:
        val = float(row[m])
        pct = (cohort[m].dropna() <= val).mean() * 100
        res.append({"metric": m, "value": val, "percentile": round(pct), "median": round(cohort[m].median(), 3),
                    "flag": "HIGH" if pct > 90 else ("LOW" if pct < 10 else "")})
    return res


@app.route("/score", methods=["GET", "POST"])
def score():
    if request.method == "GET":
        return render_template("score.html", metrics=METRICS, results=None, sectors=sorted(df["sector"].dropna().unique()))
    if request.files.get("file") and request.files["file"].filename:
        new = pd.read_csv(request.files["file"])
    else:
        new = pd.DataFrame([request.form.to_dict()])
    results = []
    for _, row in new.iterrows():
        results.append({"deal_id": row.get("deal_id", "new deal"), "company": row.get("company", ""),
                        "sector": row["sector"], "scores": score_row(row)})
    return render_template("score.html", metrics=METRICS, results=results, payload=new.to_json(orient="records"),
                           sectors=sorted(df["sector"].dropna().unique()))


@app.route("/contribute", methods=["POST"])
def contribute():
    global df
    new = pd.DataFrame(json.loads(request.form["payload"]))
    df = pd.concat([df, new], ignore_index=True)
    df.to_csv("data/benchmark.csv", index=False)
    return render_template("score.html", metrics=METRICS, results=None, msg="Added %d row(s) to the benchmark." % len(new),
                           sectors=sorted(df["sector"].dropna().unique()))


if __name__ == "__main__":
    app.run(debug=True, port=5000)
