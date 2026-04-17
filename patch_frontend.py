import re
import os

html_path = r"c:\NLP Project\Web\index.html"
js_path = r"c:\NLP Project\Web\app.js"

with open(html_path, "r", encoding="utf-8") as f:
    html = f.read()

toggle_html = """      <!-- Risk Cards -->
      <div class="risk-section-header" style="display: none; justify-content: space-between; align-items: center; margin-bottom: 16px; margin-top: 24px;" id="risk-toggle-container">
        <h3 style="font-weight: 800; font-size: 1.25rem;">ผลการวิเคราะห์</h3>
        <div class="risk-toggle" style="display: flex; gap: 8px;">
            <button id="btn-summary-risks" class="btn btn--sm btn--primary">บทสรุปผู้บริหาร</button>
            <button id="btn-raw-risks" class="btn btn--sm btn--ghost">ความเสี่ยงทั้งหมด (Raw)</button>
        </div>
      </div>
      <div class="risk-cards" """
html = html.replace('      <!-- Risk Cards -->\n      <div class="risk-cards"', toggle_html)
html = html.replace('      <div class="risk-cards" role="list"', '      <div class="risk-cards" id="risk-cards-container" role="list"')
with open(html_path, "w", encoding="utf-8") as f:
    f.write(html)


with open(js_path, "r", encoding="utf-8") as f:
    js = f.read()

# 1. Update event loop to capture the whole event on complete
js = js.replace("finalRisks = event.data;", "finalRisks = event;")

# 2. Update finishAnalysisPipelineUI
old_fn = """function finishAnalysisPipelineUI(risks) {
  var stageChunk  = document.getElementById('stage-chunk');
  var stageMap    = document.getElementById('stage-map');
  var stageReduce = document.getElementById('stage-reduce');
  var stageRender = document.getElementById('stage-render');"""

new_fn = """function finishAnalysisPipelineUI(event) {
  var risks = event.data || event;
  var rawRisks = event.raw_risks || [];
  var stats = event.stats || null;

  var stageChunk  = document.getElementById('stage-chunk');
  var stageMap    = document.getElementById('stage-map');
  var stageReduce = document.getElementById('stage-reduce');
  var stageRender = document.getElementById('stage-render');
  
  if (stats) {
    try {
      var strip = document.querySelector('.complexity-strip');
      if (strip) {
        var vals = strip.querySelectorAll('.complexity-strip__big');
        var fill = strip.querySelector('.complexity-bar__fill');
        if (fill) fill.style.width = stats.complexity_score + '%';
        var score = strip.querySelector('.complexity-strip__value');
        if (score) score.textContent = stats.complexity_score + ' / 100';
        if (vals[0]) vals[0].textContent = stats.read_time_min + ' min';
        if (vals[1]) {
            vals[1].textContent = stats.level;
            vals[1].className = 'complexity-strip__big risk-tag--' + stats.level.toLowerCase();
            vals[1].style.color = 'var(--on-surface)'; // override generic color for visibility
        }
        if (vals[2]) vals[2].textContent = stats.clauses;
        if (vals[3]) vals[3].textContent = stats.risks;
      }
    } catch(e) { console.warn(e) }
  }

  var toggleContainer = document.getElementById('risk-toggle-container');
  if (toggleContainer && rawRisks.length > 0) {
      toggleContainer.style.display = 'flex';
      var btnSummary = document.getElementById('btn-summary-risks');
      var btnRaw = document.getElementById('btn-raw-risks');
      
      btnSummary.onclick = function() {
          btnSummary.className = 'btn btn--sm btn--primary';
          btnRaw.className = 'btn btn--sm btn--ghost';
          renderRiskCards(risks);
      };
      
      btnRaw.onclick = function() {
          btnSummary.className = 'btn btn--sm btn--ghost';
          btnRaw.className = 'btn btn--sm btn--primary';
          var mapped = rawRisks.map(function(r) {
              return {
                  ui_tag: r.severity || 'INFO',
                  section_ref: r.clause_section || 'N/A',
                  title_en: r.category_en || 'Raw Risk (Map Phase)',
                  description_th: r.extracted_risk_th || '',
                  complexity_label: r.complexity || 'Medium'
              };
          });
          renderRiskCards(mapped);
      };
  }
"""
js = js.replace(old_fn, new_fn)

# 3. Update the calls in finishAnalysisPipelineUI to use `risks` safely
js = js.replace("updateDonutChart(risks);", "updateDonutChart(risks);\n  renderRiskCards(risks);")

# Remove standard renderRiskCards(risks); call that exists later in the function to avoid double render 
js = re.sub(r'setTimeout\(function \(\) \{\n\s*renderRiskCards\(risks\);\n\s*\}, 10\);', 'setTimeout(function () { /* handled by toggle */ }, 10);', js)

with open(js_path, "w", encoding="utf-8") as f:
    f.write(js)

print("Frontend patch executed successfully.")
