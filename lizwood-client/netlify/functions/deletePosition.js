// Saving from the old Editor is switched off until the rebuild replaces this
// app: this function accepted writes without any login. The original code is
// in git history.
exports.handler = async () => ({
  statusCode: 403,
  body: 'Saving is switched off.',
});
