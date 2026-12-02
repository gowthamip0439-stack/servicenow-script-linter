/* @sn-type business_rule  @sn-when before
 * Same intent as bad_before_br.js, written to standard. */
(function executeRule(current, previous) {
  var groupId = gs.getProperty('x_demo.vip_assignment_group'); // configurable, not hard-coded
  if (groupId) current.setValue('assignment_group', groupId);

  var agg = new GlideAggregate('incident');
  agg.addQuery('caller_id', current.getValue('caller_id'));
  agg.addAggregate('COUNT');
  agg.query();
  if (agg.next() && parseInt(agg.getAggregate('COUNT'), 10) > 5) {
    current.setValue('priority', 2);
    gs.info('[VIP routing] priority raised for {0}', current.getValue('number'));
  }
  // 'before' rule: no current.update(); the platform saves current.
})(current, previous);
