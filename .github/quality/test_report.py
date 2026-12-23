import unittest
from report import age_check,check_values,describe,clean,review_page,write_csv,HEADERS
import tempfile
from pathlib import Path

class Quality(unittest.TestCase):
    def setUp(self):
        self.item=dict(id="MLC1",title="Figura Azul",family_name="Figura Azul",status="active",condition="new",
                       user_product_id="MLCU1",category_id="MLC5",pictures=[{"id":"pic"}],
                       attributes=[{"id":"BRAND","value_name":"MarcaUno"}])
        self.data={"scores":{},"descriptions":{},"categories":{"MLC5":[
            {"id":"MODEL","new":True},{"id":"GTIN","conditional":True},{"id":"KIT","catalog":True}]}}
    def row(self,links=1):
        return describe(self.item,self.data,{"MLCU1":links})
    def test_flags(self):
        row=self.row()
        self.assertIn("MODEL",row["faltan_obligatorios"])
        self.assertNotIn("KIT",row["faltan_obligatorios"])
        self.assertIn("GTIN",row["revisar_condicionales"])
        self.assertEqual(row["nombre_propuesto"],"Figura Azul MarcaUno")
        self.assertFalse(self.row(2)["nombre_propuesto"])
        self.item['catalog_listing']=True
        self.assertFalse(self.row()["nombre_propuesto"])
    def test_gtin_exemption_and_absent_values(self):
        self.item["attributes"] += [{"id":"GTIN","value_id":"-1"},{"id":"EMPTY_GTIN_REASON","value_name":"Kit"}]
        self.assertFalse(self.row()["revisar_condicionales"])
        self.item["condition"]="used"
        self.assertFalse(self.row()["faltan_obligatorios"])
    def test_unknowns_are_not_gaps(self):
        self.data["categories"]={}
        self.assertFalse(self.row()["faltan_obligatorios"])
        self.assertIsNone(self.row()["puntaje_ml"])
        self.assertEqual(self.row()["descripcion"],"no verificada")
        self.assertEqual(clean(" =1+1"),"'=1+1")
    def test_filter_shared_offers(self):
        self.data["scores"]["MLCU1"]={"score":0,"pending":[{"listing":"MLC8","warning":True,"label":"Otro","key":"X"}]}
        self.assertFalse(self.row()["alertas_ml"])
        self.assertEqual(self.row()["puntaje_ml"],0)
    def test_age_units(self):
        attrs={"MIN_RECOMMENDED_AGE":"18 años","RECOMMENDED_AGE_GROUP":"18-24 meses"}
        self.assertIn("18 años",age_check(attrs))
        attrs["MIN_RECOMMENDED_AGE"]="1,5 años"
        self.assertFalse(age_check(attrs))
        self.assertTrue(age_check({"MAX_RECOMMENDED_AGE":"3 s"}))
        self.assertTrue(age_check({"MIN_RECOMMENDED_AGE":"3 años","MAX_RECOMMENDED_AGE":"12 meses"}))
        self.assertFalse(age_check({}))
    def test_prioritize_values(self):
        self.item["attributes"].extend([{"id":"MIN_RECOMMENDED_AGE","value_name":"3 s"},{"id":"COLOR","value_name":"Foto"}])
        row=self.row()
        check_values(row,self.item)
        self.assertTrue(row["verificar_edad"])
        self.assertEqual(row["valores_por_comprobar"],"COLOR = Foto")
        self.assertFalse(row["nombre_propuesto"])
    def test_offline_review(self):
        with tempfile.TemporaryDirectory() as tmp:
            path=Path(tmp)
            row=self.row()
            row['titulo']='</script><script>alert(1)</script>'
            write_csv(path/'quality.csv',HEADERS,[row])
            review_page(path/'quality.csv',path/'review.html','123','2026-12-23')
            html=(path/'review.html').read_text()
            self.assertNotIn(row['titulo'],html)
            self.assertIn('actions/runs/123',html)
            self.assertNotIn('__DATA__',html)
    def test_variants(self):
        self.item['variations']=[{'attribute_combinations':[dict(id='MODEL',value_id='7')]}]
        self.assertFalse(self.row()['faltan_obligatorios'])
        self.item['variations'].append({})
        self.assertIn('MODEL',self.row()['faltan_obligatorios'])

if __name__=='__main__':
    unittest.main()
