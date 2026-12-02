/* @sn-type client_script
 * Same intent as bad_client_script.js, written to standard. */
function onChange(control, oldValue, newValue, isLoading) {
  if (isLoading || newValue === '') return;
  var ga = new GlideAjax('x_demo.UserUtilsAjax');
  ga.addParam('sysparm_name', 'getLocation');
  ga.addParam('sysparm_user', newValue);
  ga.getXMLAnswer(function (answer) {
    if (answer) g_form.setValue('location', answer);
  });
}
