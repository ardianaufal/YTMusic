import Foundation

public enum AuthScripts {
    public static let passkeyFallbackScript = #"""
    (function () {
      'use strict';
      var host = (window.location && window.location.hostname ? window.location.hostname : '').toLowerCase();
      var isGoogleAuth =
        /^accounts\.google\.[a-z]{2,3}(\.[a-z]{2})?$/.test(host) ||
        host === 'accounts.youtube.com';
      if (!isGoogleAuth) {
        return;
      }

      try {
        delete window.PublicKeyCredential;
      } catch (_err) {}
      if (typeof window.PublicKeyCredential !== 'undefined') {
        try {
          Object.defineProperty(window, 'PublicKeyCredential', {
            configurable: true,
            enumerable: false,
            value: undefined,
            writable: true,
          });
        } catch (_err) {}
      }

      function makeNotAllowedError() {
        if (typeof DOMException === 'function') {
          return new DOMException(
            'Passkeys are unavailable in embedded web views.',
            'NotAllowedError'
          );
        }
        var err = new Error('Passkeys are unavailable in embedded web views.');
        err.name = 'NotAllowedError';
        return err;
      }

      var creds = window.navigator && window.navigator.credentials;
      var target =
        (window.CredentialsContainer && window.CredentialsContainer.prototype) ||
        creds;
      if (!target || target.__ytMusicPasskeyGuarded) {
        return;
      }
      target.__ytMusicPasskeyGuarded = true;

      if (typeof target.get === 'function') {
        var origGet = target.get;
        target.get = function (options) {
          if (options && options.publicKey) {
            return Promise.reject(makeNotAllowedError());
          }
          return origGet.call(this, options);
        };
      }

      if (typeof target.create === 'function') {
        var origCreate = target.create;
        target.create = function (options) {
          if (options && options.publicKey) {
            return Promise.reject(makeNotAllowedError());
          }
          return origCreate.call(this, options);
        };
      }
    })();
    """#
}
