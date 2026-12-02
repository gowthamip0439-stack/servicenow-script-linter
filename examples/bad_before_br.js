/* @sn-type business_rule  @sn-when before
 * Intentionally bad example used by the tests and the README demo. */
(function executeRule(current, previous) {
  var grp = '0123456789abcdef0123456789abcdef';
  current.assignment_group = grp;
  gs.log('setting group');
  var gr = new GlideRecord('incident');
  gr.addQuery('caller_id', current.caller_id);
  gr.query();
  if (gr.getRowCount() > 5) {
    current.priority = 2;
  }
  while (gr.next()) {
    var task = new GlideRecord('task_sla');
    task.addQuery('task', gr.sys_id);
    task.query();
  }
  current.update();
})(current, previous);
