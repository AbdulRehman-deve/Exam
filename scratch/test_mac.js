const os = require('os');
const { execSync } = require('child_process');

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

function getClientMacAddress(req) {
  try {
    let clientIp = req?.headers?.['x-forwarded-for'] || 
                   req?.connection?.remoteAddress || 
                   req?.socket?.remoteAddress || 
                   req?.ip || '';
    if (clientIp.includes(',')) {
      clientIp = clientIp.split(',')[0].trim();
    }
    if (clientIp.startsWith('::ffff:')) {
      clientIp = clientIp.replace('::ffff:', '');
    }

    if (!clientIp || clientIp === '127.0.0.1' || clientIp === '::1' || clientIp === 'localhost') {
      return {
        ip: clientIp || '127.0.0.1',
        mac: getLocalPrimaryMac()
      };
    }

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

const localRes = getClientMacAddress({ ip: '127.0.0.1' });
console.log('Localhost test:', localRes);

const lanRes = getClientMacAddress({ ip: '10.0.17.1' });
console.log('LAN test (10.0.17.1):', lanRes);
