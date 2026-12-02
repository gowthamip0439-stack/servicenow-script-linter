/* @sn-type client_script
 * Intentionally bad onChange example. */
function onChange(control, oldValue, newValue, isLoading) {
  if (isLoading || newValue === '') return;
  var gr = new GlideRecord('sys_user');
  gr.get(newValue);
  document.getElementById('incident.location').value = gr.location;
  var ga = new GlideAjax('UserUtils');
  ga.addParam('sysparm_name', 'getManager');
  ga.getXMLWait();
}
