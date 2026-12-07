"""
Grafikoni statistike za PDF izveštaj (GET /api/stats/plots/).

Grafikoni se crtaju objektnim API-jem (matplotlib.figure.Figure, bez pyplot-a): nema globalnog
stanja figura ni GUI backend-a, a slike se čuvaju u memoriji (BytesIO), ne na disku, pa se
zahtevi različitih korisnika ne mešaju. Matplotlib ipak nije garantovano thread-safe (dele se keševi
fontova i teksta), pa se crtanje dodatno izvršava pod lock-om.
"""
import base64
import gc
import math
import threading
from io import BytesIO

from matplotlib.figure import Figure
from matplotlib.gridspec import GridSpec
from matplotlib.patches import Circle
from matplotlib.ticker import FuncFormatter

from receipt import statistics

#* Ista paleta kao grafikoni na FE-u (--chart-1 ... --chart-5): iznosi zeleni, broj računa plav
AMOUNT_COLOR = "#087f3c"
COUNT_COLOR = "#257de0"
GRID_COLOR = "#e5e5e5"
PIE_COLORS = ["#087f3c", "#257de0", "#f47230", "#6a4ce2", "#ee7fac"]
PIE_LABEL_PROPS = {"fontsize": 7, "color": "white", "fontweight": "bold"}
PIE_WEDGE_PROPS = {"linewidth": 2, "edgecolor": "white", "linestyle": "solid", "antialiased": True}
DPI = 400

WEEKDAY_LABELS = {1: "Pon", 2: "Uto", 3: "Sre", 4: "Čet", 5: "Pet", 6: "Sub", 7: "Ned"}
MONTH_LABELS = {1: "Jan", 2: "Feb", 3: "Mar", 4: "Apr", 5: "Maj", 6: "Jun", 7: "Jul", 8: "Avg", 9: "Sep", 10: "Okt", 11: "Nov", 12: "Dec"}
TIME_LABELS = {
    "hours": lambda hour: f"{hour:02d}:00",
    "weekdays": WEEKDAY_LABELS.get,
    "months": MONTH_LABELS.get,
}
MAX_ITEM_LABEL = 30

_RENDER_LOCK = threading.Lock()


COMPACT_UNITS = ((1, ""), (1_000, "k"), (1_000_000, "M"), (1_000_000_000, " mlrd"))


def compact_number(value):
    """
    Kratak zapis broja na grafikonu, isti kao na FE-u (formatCompactNumber u src/lib/statsCharts.ts):
    do 999 ceo broj, zatim hiljade i milioni sa najviše jednom decimalom i decimalnim zarezom
    (950 -> "950", 1500 -> "1,5k", 25449 -> "25,4k", 999960 -> "1M", 2500000 -> "2,5M").
    """
    value = float(value)
    sign = "-" if value < 0 else ""
    absolute = abs(value)
    for index, (divisor, suffix) in enumerate(COMPACT_UNITS):
        #* Zaokruživanje polovine naviše, kao Math.round (round() bi 2,5 zaokružio na 2)
        scaled = math.floor(absolute / divisor * 10 + 0.5) / 10 if divisor > 1 else math.floor(absolute + 0.5)
        #* Veća jedinica tek kada bi zaokružena vrednost bila 1000 ili više (999960 -> "1M", ne "1000k")
        if scaled < 1000 or index == len(COMPACT_UNITS) - 1:
            #* Srpski zapis: tačka za hiljade, zarez za decimale, bez ",0"
            number = f"{scaled:,.1f}".translate(str.maketrans(",.", ".,")).removesuffix(",0")
            return f"{sign}{number}{suffix}"


def time_series_data(rows, unit):
    """
    (labele, broj računa, potrošnja) za bar grafikon po vremenu. Labela se pravi iz broja kante
    (sat, ISO dan u nedelji, mesec), pa prati redosled kanti (sati: 01:00 ... 23:00, 00:00).
    """
    label = TIME_LABELS[unit]
    return [label(row["bucket"]) for row in rows], [row["count"] for row in rows], [row["spent"] for row in rows]


def pie_data(rows, label_key, value_key):
    #* matplotlib pie ne prihvata Decimal (SUM iz baze), već int/float
    return [row[label_key] for row in rows], [float(row[value_key]) for row in rows]


def items_data(items):
    labels = [item["name"] if len(item["name"]) <= MAX_ITEM_LABEL else f'{item["name"][:MAX_ITEM_LABEL - 3]}...' for item in items]
    return labels, [item["price"] for item in items]


def short_number(x, pos=None):
    """
    Oznaka na osi (FuncFormatter prosleđuje i poziciju): hiljade i milioni sa najviše jednom
    decimalom (2500 -> "2,5k", 15000 -> "15k"). Bez decimale bi se susedne oznake ponavljale
    (3500 i 4000 -> "4k").
    """
    return compact_number(x)


def _to_base64_png(fig):
    buffer = BytesIO()
    fig.savefig(buffer, format="png", bbox_inches="tight", dpi=DPI)
    return base64.b64encode(buffer.getvalue()).decode("utf-8")


def _add_horizontal_grid(fig):
    for ax in fig.get_axes():
        ax.tick_params(axis="both", which="both", labelsize=7)
        for tick in ax.get_yticks():
            ax.axhline(tick, color=GRID_COLOR, linestyle="-", linewidth=0.5, zorder=1)


def _time_bars_figure(weekdays, months, hours, weekday_values, month_values, hour_values, color, short_numbers):
    """Tri bar grafikona: po danima, po mesecima (gore) i po satima (dole)."""
    fig = Figure(figsize=(10, 8))
    gs = GridSpec(2, 5, figure=fig, height_ratios=[3, 4])
    bar_style = {"color": color, "zorder": 2}
    panels = [
        (gs[0, 0:2], weekdays, weekday_values, "Po danima"),
        (gs[0, 2:], months, month_values, "Po mesecima"),
        (gs[1, :], hours, hour_values, "Po satima"),
    ]
    for position, labels, values, title in panels:
        ax = fig.add_subplot(position)
        ax.bar(labels, values, **bar_style)
        if short_numbers:
            ax.yaxis.set_major_formatter(FuncFormatter(short_number))
        ax.set_title(title, fontsize=14)
    ax.set_xlim(-0.5, len(hours) - 0.5)
    _add_horizontal_grid(fig)
    fig.subplots_adjust(wspace=0.4, hspace=0.3)
    return fig


def _donut(ax, values, labels, title):
    ax.set_title(title, fontsize=13, y=0.92)
    #* Bez podataka (npr. ADMIN nema svoje tipove preduzeća) pie ne može da se nacrta (zbir 0)
    if not values or sum(values) == 0:
        ax.text(0.5, 0.5, "Nema podataka", ha="center", va="center", fontsize=10, color="#777777", transform=ax.transAxes)
        ax.set_axis_off()
        return

    total = float(sum(values))

    def absolute_value(percent):
        return compact_number(percent / 100 * total)

    ax.pie(x=values, autopct=absolute_value, textprops=PIE_LABEL_PROPS, pctdistance=0.8, wedgeprops=PIE_WEDGE_PROPS, colors=PIE_COLORS, startangle=90)
    ax.legend(labels=labels, loc='lower center', bbox_to_anchor=(0.3, -0.18, 0.5, 1), prop={'size': 8}, frameon=False)
    ax.add_artist(Circle(xy=(0, 0), radius=.4, facecolor='white'))


def _donuts_figure(spent_values, spent_labels, visited_values, visited_labels, visited_title):
    fig = Figure(figsize=(10, 6))
    gs = GridSpec(1, 4, figure=fig)
    _donut(fig.add_subplot(gs[0, 0:2]), spent_values, spent_labels, 'Najveći troškovi')
    _donut(fig.add_subplot(gs[0, 2:]), visited_values, visited_labels, visited_title)
    fig.subplots_adjust(wspace=0.01, hspace=0.3)
    return fig


def _items_figure(item_labels, item_values):
    fig = Figure(figsize=(10, 8))
    gs = GridSpec(3, 1, figure=fig)
    ax = fig.add_subplot(gs[0:2, :])
    ax.bar(item_labels, item_values, color=AMOUNT_COLOR, zorder=2)
    ax.yaxis.set_major_formatter(FuncFormatter(short_number))
    ax.set_title("Najskuplje", fontsize=14)
    _add_horizontal_grid(fig)
    for label in ax.get_xticklabels():
        label.set(rotation=-45, ha="left", rotation_mode="anchor")
    fig.subplots_adjust(wspace=0.4, hspace=0.3)
    return fig


def build_statistics_plots(user, period):
    """Vraća {"receipts", "spending", "companies", "types", "items"}: PNG slike kodirane u base64."""
    hours, hr_counts, hr_spent = time_series_data(statistics.receipts_by_time(user, period, "hours"), "hours")
    weekdays, wd_counts, wd_spent = time_series_data(statistics.receipts_by_time(user, period, "weekdays"), "weekdays")
    months, mo_counts, mo_spent = time_series_data(statistics.receipts_by_time(user, period, "months"), "months")

    msc_labels, msc_values = pie_data(statistics.top_companies(user, period, 5, "spent"), "companyName", "priceSum")
    mst_labels, mst_values = pie_data(statistics.top_types(user, period, 5, "spent"), "companyType", "priceSum")
    mvc_labels, mvc_values = pie_data(statistics.top_companies(user, period, 5, "visits"), "companyName", "receiptCount")
    mvt_labels, mvt_values = pie_data(statistics.top_types(user, period, 5, "visits"), "companyType", "receiptCount")

    item_labels, item_values = items_data(statistics.most_valuable_items(user, period, 10))

    figures = {
        "receipts": lambda: _time_bars_figure(
            weekdays, months, hours, wd_counts, mo_counts, hr_counts, color=COUNT_COLOR, short_numbers=False
        ),
        "spending": lambda: _time_bars_figure(
            weekdays, months, hours, wd_spent, mo_spent, hr_spent, color=AMOUNT_COLOR, short_numbers=True
        ),
        "companies": lambda: _donuts_figure(msc_values, msc_labels, mvc_values, mvc_labels, 'Najposećenija'),
        "types": lambda: _donuts_figure(mst_values, mst_labels, mvt_values, mvt_labels, 'Najposećeniji'),
        "items": lambda: _items_figure(item_labels, item_values),
    }
    with _RENDER_LOCK:
        images = {name: _to_base64_png(make_figure()) for name, make_figure in figures.items()}
        #* Figura i njen canvas se međusobno referenciraju, pa ih oslobađa tek garbage collector, a
        #* slike od 400 DPI zauzimaju ~150 MB; bez ovoga proces ih drži do sledećeg prolaza GC-a.
        gc.collect()
    return images
