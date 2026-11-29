# app.ncgroup.co.il

קיצורי הדרך הקצרים למערכות של NC Group. כל push ל-main מתפרסם אוטומטית ב-Netlify.

- `site/` — מה שמתפרסם. תיקייה לכל מערכת (`site/<שם>/index.html`) שעוטפת את מערכת ה-Apps Script.
- `site/_redirects` — קישורים ישירים (`/<שם>/go`).
- לא גוררים קבצים ל-Netlify ידנית: הדחיפה הבאה תדרוס אותם.
- הפרסום מופעל אוטומטית אחרי כל push, דרך `.github/workflows/publish.yml` (Build hook של Netlify).
