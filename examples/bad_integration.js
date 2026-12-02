/* @sn-type script_include
 * Intentionally bad example: credentials in code (fake values). */
var LegacyClient = Class.create();
LegacyClient.prototype = {
  initialize: function () {
    this.password = 'changeme-demo';
  },
  call: function (payload) {
    var r = new sn_ws.RESTMessageV2();
    r.setRequestHeader('Authorization', 'Basic ZGVtbzpkZW1vLW9ubHk=');
    return eval(payload);
  },
  type: 'LegacyClient',
};
