"""Generate the review queue from a checked snapshot. No network, tokens or writes to listings."""
import datetime
import collections
import csv
import json
import os
from pathlib import Path
import re
import sys
import unicodedata

HEADERS = ("prioridad id sku titulo estado stock vendidos tarea_principal faltan_obligatorios "
           "revisar_condicionales observaciones fotos descripcion puntaje_ml nivel_ml alcance_puntaje "
           "alertas_ml oportunidades_ml reglas_ml categoria_verificada category_id user_product_id "
           "familia_actual nombre_propuesto permalink").split()
REVIEW = "id sku familia_actual nombre_propuesto user_product_id permalink aprobado".split()


def clean(value):
    if not isinstance(value, str):
        return value
    value = " ".join(value.split())
    return "'" + value if value.startswith(("=", "+", "-", "@")) else value


def simple(s):
    return " ".join(re.findall(r"[a-z0-9]+", unicodedata.normalize("NFKD", s.casefold()).encode("ascii","ignore").decode()))


def attributes(items):
    result = {}
    for a in items or []:
        value = str(a.get("value_name") or "").strip()
        identifier = str(a.get("value_id") or "").strip()
        if identifier != "-1" and (value or identifier):
            result[a["id"]] = value or identifier
    return result


def suggestion(item, brand, linked):
    name = (item.get("family_name") or "").strip()
    if (linked or item.get("catalog_listing") or item["status"] != "active" or not name
            or len(name.split()) >= 3 or len(simple(brand)) < 2 or simple(brand).isdigit()
            or simple(brand) in {"generico","generica","sin marca","otra","otro","no aplica","ninguna","no se especifica"}
            or simple(brand) in simple(name) or simple(brand) in simple(item.get("title") or "")
            or not re.search(r"[a-z]{3}", simple(name))):
        return ""
    draft = name + " " + brand
    if len(draft) > 60 or len(draft.split()) < 3 or re.search(r"[<>=@+]|https?://", draft, re.I):
        return ""
    return draft


def months(number, unit):
    return float(number.replace(",", ".")) * (12 if unit.startswith("a") else 1)


def age_check(attrs):
    # Compare only explicit units and disjoint ranges. Do not infer any replacement age.
    ages = []
    for field in ("MIN_RECOMMENDED_AGE", "MAX_RECOMMENDED_AGE"):
        value = attrs.get(field, "")
        if not value:
            ages.append(None)
            continue
        match = re.fullmatch(r"(\d+(?:[.,]\d+)?)\s*(años?|anos?|mes(?:es)?)", value.casefold().strip())
        if not match:
            return "Unidad de edad por verificar en " + field + " (" + value + ")"
        ages.append(months(*match.groups()))
    low, high = ages
    if low is not None and high is not None and low > high:
        return "Edad mínima " + attrs["MIN_RECOMMENDED_AGE"] + " superior a la máxima " + attrs["MAX_RECOMMENDED_AGE"]
    group = attrs.get("RECOMMENDED_AGE_GROUP", "")
    match = re.fullmatch(r"(\d+)\s*[-–]\s*(\d+)\s*(años?|anos?|mes(?:es)?)",group.casefold().strip())
    if match:
        first,last,unit = match.groups()
        if low is not None and low > months(last,unit):
            return "Edad mínima " + attrs["MIN_RECOMMENDED_AGE"] + " y grupo " + group
        if high is not None and high < months(first,unit):
            return "Edad máxima " + attrs["MAX_RECOMMENDED_AGE"] + " y grupo " + group
    return ""


def check_values(row, item):
    attrs = attributes(item.get("attributes"))
    row["verificar_edad"] = age_check(attrs)
    fields = []
    for k in ("COLOR","MODEL","BRAND","CHARACTER"):
        v=attrs.get(k,"")
        if v and (v in {".","-","..."} or simple(v) in {"foto","ver foto","segun foto","no se especifica"}):
            fields.append(k + " = " + v)
    row["valores_por_comprobar"] = " · ".join(fields)
    if row["estado"] == "closed":
        return
    if row["verificar_edad"]:
        row["prioridad"] = "1 Revisar primero"
        row["tarea_principal"] = "Contrastar edades con el empaque y la ficha del fabricante antes de publicar. " + row["verificar_edad"]
        row["nombre_propuesto"] = ""
    elif fields and row["prioridad"] != "1 Revisar primero":
        row["prioridad"] = "3 Antes de reactivar" if row["estado"]=="paused" else "2 Mejorar"
        row["tarea_principal"] = "Verificar el valor real o si el atributo no corresponde: " + row["valores_por_comprobar"]


def prioritize(rows, items):
    by_id = {i["id"]:i for i in items}
    for row in rows:
        check_values(row,by_id[row["id"]])
    rows.sort(key=lambda r:(r["prioridad"], not bool(r["verificar_edad"]), r["estado"]!="active",
              not bool(r["faltan_obligatorios"]), not bool(r["alertas_ml"]), -int(r["vendidos"] or 0), r["id"]))


def describe(item, evidence, links):
    key = item["id"]
    up = item.get("user_product_id")
    closed = item["status"] == "closed"
    attrs = attributes(item.get("attributes"))
    variants = [attributes((v.get("attributes") or [])+(v.get("attribute_combinations") or []))
                for v in item.get("variations") or []]
    def present(field):
        return field in attrs or (variants and all(field in v for v in variants))

    rules = evidence["categories"].get(item["category_id"])
    missing, conditional = [], []
    for a in rules or []:
        field = a["id"]
        if present(field) or field == "EMPTY_GTIN_REASON":
            continue
        if field == "GTIN" and present("EMPTY_GTIN_REASON") and not a.get("required"):
            continue
        label = (a.get("name") or field) + " (" + field + ")"
        if (a.get("required") or (a.get("new") and item.get("condition") == "new")
                or (a.get("catalog") and item.get("catalog_listing"))):
            missing.append(label)
        elif a.get("conditional"):
            conditional.append(label)
    quality = evidence["scores"].get(up or key) or {}
    warnings, opportunities, keys = [], [], []
    for rule in quality.get("pending", []):
        if rule.get("listing") and rule["listing"] != key:
            continue
        keys.append(rule["key"])
        (warnings if rule["warning"] else opportunities).append(rule["label"])

    desc = evidence["descriptions"].get(key, "no verificada")
    photos = len({p.get("id") or p.get("secure_url") or p.get("url") for p in item.get("pictures", [])
                  if p.get("id") or p.get("secure_url") or p.get("url")})
    issues = []
    for field,label in [("title","título"),("condition","condición")]:
        if not str(item.get(field) or "").strip():
            missing.append(label)
    if not photos:
        issues.append("Sin fotos")
    if desc == "vacía":
        issues.append("Descripción vacía")
    if desc == "sin respuesta (404)":
        issues.append("Verificar descripción en la publicación")
    if not present("SELLER_SKU"):
        issues.append("Falta SKU interno")
    if not present("BRAND") and not any("(BRAND)" in f for f in missing):
        issues.append("Verificar marca")
    if not present("GTIN") and not present("EMPTY_GTIN_REASON") and not any("(GTIN)" in f for f in missing+conditional):
        issues.append("Revisar si corresponde GTIN")
    if len((item.get("title") or "").split()) < 3:
        issues.append("Título de menos de tres palabras")
    if photos == 1:
        issues.append("Una sola foto")
    if "picture_download_pending" in item.get("sub_status",[]):
        issues.append("Foto pendiente de descarga")

    draft = suggestion(item, attrs.get("BRAND",""), links.get(up,1)>1)
    if closed:
        action = "Cerrada. Solo referencia"
    elif item["status"] == "under_review":
        action = "Consultar el motivo de revisión en Mercado Libre"
    elif missing:
        action = "Comprobar y completar en la ficha: " + ", ".join(missing)
    elif not photos:
        action = "Subir una foto del producto real"
    elif warnings:
        action = warnings[0]
    elif desc == "vacía":
        action = "Describir contenido, medidas y uso con datos del fabricante"
    elif not present("SELLER_SKU"):
        action = "Asignar el código interno confirmado en inventario"
    elif conditional:
        action = "Comprobar si corresponde: " + ", ".join(conditional)
    elif desc == "sin respuesta (404)":
        action = "Comprobar si hay descripción antes de redactarla"
    elif draft:
        action = "Revisar nombre de familia propuesto con la marca registrada en la ficha"
    elif photos == 1:
        action = "Añadir vista lateral y foto del contenido real del empaque"
    elif opportunities:
        action = opportunities[0]
    elif issues:
        action = issues[0]
    else:
        action = "Sin hallazgos en los campos verificados"

    urgent = missing or warnings or not photos or desc=="vacía" or item["status"]=="under_review"
    if closed:
        priority = "5 Cerrada"
    elif not (urgent or conditional or issues or opportunities or draft):
        priority = "4 Sin hallazgos"
    elif item["status"] == "paused":
        priority = "3 Antes de reactivar"
    elif urgent:
        priority = "1 Revisar primero"
    else:
        priority = "2 Mejorar"
    def join(items):
        return " · ".join(dict.fromkeys(items))
    return dict(zip(HEADERS, [
        priority,key,attrs.get("SELLER_SKU",""),item.get("title"),item["status"],item.get("available_quantity"),
        item.get("sold_quantity"),action,join(missing),join(conditional),join(issues),photos,desc,
        quality.get("score"),quality.get("level"),("Producto compartido" if up else "Publicación") if quality else "Sin dato",
        join(warnings),join(opportunities),join(keys),"sí" if rules is not None else "no",item["category_id"],up,
        item.get("family_name"),draft,item.get("permalink")
    ], strict=True))


def write_csv(path, headers, rows):
    with path.open("x",encoding="utf-8-sig",newline="") as f:
        writer=csv.writer(f,delimiter=";")
        writer.writerow(headers)
        for row in rows:
            writer.writerow([clean(row.get(h,"")) for h in headers])


def review_page(report_path, output, run, date):
    if not re.fullmatch("[0-9]+",run) or not re.fullmatch(r"\d{4}-\d\d-\d\d", date):
        raise ValueError("Invalid review metadata")
    with report_path.open(encoding="utf-8-sig",newline="") as source:
        rows=list(csv.DictReader(source,delimiter=";"))
    if len({r["id"] for r in rows})!=len(rows):
        raise ValueError("Non-unique review IDs")
    data=json.dumps(rows,ensure_ascii=False,separators=(",",":"))
    # Keep all API strings inside an inert JSON block. The page uses textContent for rendering.
    data=data.replace("<",r"\u003c").replace(">",r"\u003e").replace("&",r"\u0026")
    template=Path(__file__).with_name("review.html").read_text(encoding="utf-8")
    url="https://github.com/Jugueteria-Cuncuna/mercadolibre-oauth/actions/runs/"+run
    html=template.replace("__DATE__",date).replace("__RUN__",url).replace("__DATA__",data)
    output.write_text(html,encoding="utf-8")


def report(folder):
    evidence=json.loads((folder/"evidence.json").read_text(encoding="utf-8"))
    with (folder/"products.jsonl").open(encoding="utf-8") as f:
        items = [json.loads(line) for line in f]
    links=collections.Counter(i.get("user_product_id") for i in items)
    if len({r["id"] for r in items})!=len(items):
        raise ValueError("Duplicate listing")
    rows=[describe(i,evidence,links) for i in items]
    prioritize(rows,items)
    save_reports(folder,rows)


def save_reports(folder,rows):
    drafts=[r for r in rows if r["nombre_propuesto"]]
    write_csv(folder/"quality.csv",HEADERS+["verificar_edad","valores_por_comprobar"],rows)
    write_csv(folder/"review.csv",REVIEW,drafts)
    opened=[r for r in rows if r["estado"]!="closed"]
    stamp=datetime.datetime.now(datetime.timezone.utc).date().isoformat()
    review_page(folder/"quality.csv",folder/"review.html",os.getenv("GITHUB_RUN_ID","0"),stamp)
    metrics=[
        ("Publicaciones",len(rows)),("Publicaciones no cerradas",len(opened)),
        ("Con reglas de categoría verificadas",sum(r["categoria_verificada"]=="sí" for r in opened)),
        ("Con puntaje informado por Mercado Libre",sum(r["puntaje_ml"] is not None for r in opened)),
        ("Con descripción verificada",sum(r["descripcion"] in ("presente","vacía") for r in opened)),
        ("Con campos obligatorios por comprobar",sum(bool(r["faltan_obligatorios"]) for r in opened)),
        ("Con edades o unidades por verificar",sum(bool(r["verificar_edad"]) for r in opened)),
        ("Con valores de relleno por comprobar",sum(bool(r["valores_por_comprobar"]) for r in opened)),
        ("Con una sola foto",sum(r["fotos"]==1 for r in opened)),
        ("Con alertas de Mercado Libre",sum(bool(r["alertas_ml"]) for r in opened)),
        ("Sin SKU",sum(not r["sku"] for r in opened)),
        ("Con nombre de familia propuesto para revisión",len(drafts))]
    summary=["# Calidad de las publicaciones","", "| Revisión | Total |","| --- | ---: |"]
    summary += [f"| {k} | {v} |" for k,v in metrics]
    summary += ["","Las métricas de campos y cobertura excluyen las publicaciones cerradas y pueden superponerse.",
      "El puntaje es de Mercado Libre y puede compartirse entre publicaciones del mismo producto. Una celda vacía indica que el dato no se pudo verificar.",
      "Los campos condicionales y las sugerencias editoriales requieren revisión. Una respuesta 404 no confirma que falte la descripción.",
      "Se priorizan edades incompatibles o sin unidad clara, publicaciones activas, faltantes obligatorios, alertas y unidades vendidas. Revise los datos contra el empaque antes de cambiar la publicación.",
      "No se aplicaron cambios. Las propuestas de nombre usan solo la marca y el nombre de familia de la ficha."]
    text="\n".join(summary)+"\n"
    (folder/"summary.md").write_text(text,encoding="utf-8")
    if os.environ.get("GITHUB_STEP_SUMMARY"):
        with open(os.environ["GITHUB_STEP_SUMMARY"],"a",encoding="utf-8") as out:
            out.write(text)
    print("Quality report verified for",len(rows),"unique listings.")


if __name__=="__main__":
    report(Path(sys.argv[1]))
