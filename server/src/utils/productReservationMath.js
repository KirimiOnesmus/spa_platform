'use strict';

function availableFromOnHand(onHand, reserved) {
  return Math.max(0, Number(onHand || 0) - Number(reserved || 0));
}

module.exports = { availableFromOnHand };
