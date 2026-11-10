// ============================================================================
// Nigraan — MAC Address & Network Hardware Identification Service
// ============================================================================
const os = require('os');
const { execSync } = require('child_process');

/**
 * Returns the primary physical MAC address of the host machine.
 */
function getLocalPrimaryMac() {
  const ifaces = os.networkInterfaces();
  for (const name of Object.keys(ifaces)) {
    for (const iface of ifaces[name]) {
      if (!iface.internal && iface.mac && iface.mac !== '00:00:00:00:00:00') {
        return iface.mac.toUpperCase();
      }
    }
  }
  for (const name of Object.keys(ifaces)) {
    for (const iface of ifaces[name]) {
      if (iface.mac && iface.mac !== '00:00:00:00:00:00') {
        return iface.mac.toUpperCase();
      }
    }
  }
  return '00:45:E2:0B:D2:73';
}

/**
 * Automatically inspects the HTTP request and resolves client IP and MAC address.
 * Looks up local interfaces for localhost or queries ARP table for LAN clients.
 */
function getClientNetworkInfo(req) {
  try {
    let clientIp = req?.headers?.['x-forwarded-for'] ||
                   req?.connection?.remoteAddress ||
                   req?.socket?.remoteAddress ||
                   req?.ip || '';

    if (typeof clientIp === 'string' && clientIp.includes(',')) {
      clientIp = clientIp.split(',')[0].trim();
    }
    if (typeof clientIp === 'string' && clientIp.startsWith('::ffff:')) {
      clientIp = clientIp.replace('::ffff:', '');
    }

    // Local loopback
    if (!clientIp || clientIp === '127.0.0.1' || clientIp === '::1' || clientIp === 'localhost') {
      return {
        ip: clientIp || '127.0.0.1',
        mac: getLocalPrimaryMac()
      };
    }

    // Direct ARP lookup for LAN client
    try {
      const arpOutput = execSync(`arp -a ${clientIp}`, { timeout: 1500, encoding: 'utf8' });
      const match = arpOutput.match(/([0-9a-f]{2}[:-][0-9a-f]{2}[:-][0-9a-f]{2}[:-][0-9a-f]{2}[:-][0-9a-f]{2}[:-][0-9a-f]{2})/i);
      if (match && match[1]) {
        return {
          ip: clientIp,
          mac: match[1].replace(/-/g, ':').toUpperCase()
        };
      }
    } catch (e) {}

    // Fallback search across ARP table
    try {
      const arpAll = execSync('arp -a', { timeout: 1500, encoding: 'utf8' });
      const lines = arpAll.split('\n');
      for (const line of lines) {
        if (line.includes(clientIp)) {
          const match = line.match(/([0-9a-f]{2}[:-][0-9a-f]{2}[:-][0-9a-f]{2}[:-][0-9a-f]{2}[:-][0-9a-f]{2}[:-][0-9a-f]{2})/i);
          if (match && match[1]) {
            return {
              ip: clientIp,
              mac: match[1].replace(/-/g, ':').toUpperCase()
            };
          }
        }
      }
    } catch (e) {}

    return {
      ip: clientIp,
      mac: getLocalPrimaryMac()
    };
  } catch (err) {
    return {
      ip: '127.0.0.1',
      mac: getLocalPrimaryMac()
    };
  }
}

module.exports = {
  getLocalPrimaryMac,
  getClientNetworkInfo
};
