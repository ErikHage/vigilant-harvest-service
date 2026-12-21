'use strict';

var dbm;
var type;
var seed;
var fs = require('fs');
var path = require('path');
var Promise;

/**
  * We receive the dbmigrate dependency from dbmigrate initially.
  * This enables us to not have to rely on NODE_PATH.
  */
exports.setup = function(options, seedLink) {
  dbm = options.dbmigrate;
  type = dbm.dataType;
  seed = seedLink;
  Promise = options.Promise;
};

/*
 * The existing maps go to the latest planting year, so there must be one. This is checked before
 * any of the SQL runs, because MySQL can't roll back a table change: a failure part way through
 * would leave the tables half changed.
 */
function checkThereIsAYearForTheMaps(db) {
  return db.runSql(
    'SELECT (SELECT COUNT(*) FROM maps) AS maps, (SELECT COUNT(*) FROM planting_years) AS years'
  ).then(function(rows) {
    var counts = rows[0];
    if (Number(counts.maps) > 0 && Number(counts.years) === 0) {
      throw new Error('There are ' + counts.maps + ' maps but no planting year to put them in. ' +
        'Add a planting year, then run the migration again.');
    }
  });
}

exports.up = function(db) {
  var filePath = path.join(__dirname, 'sqls', '20261220120000-maps-per-year-up.sql');
  return checkThereIsAYearForTheMaps(db).then(function() {
    return new Promise( function( resolve, reject ) {
      fs.readFile(filePath, {encoding: 'utf-8'}, function(err,data){
        if (err) return reject(err);
        console.log('received data: ' + data);

        resolve(data);
      });
    });
  })
  .then(function(data) {
    return db.runSql(data);
  });
};

exports.down = function(db) {
  var filePath = path.join(__dirname, 'sqls', '20261220120000-maps-per-year-down.sql');
  return new Promise( function( resolve, reject ) {
    fs.readFile(filePath, {encoding: 'utf-8'}, function(err,data){
      if (err) return reject(err);
      console.log('received data: ' + data);

      resolve(data);
    });
  })
  .then(function(data) {
    return db.runSql(data);
  });
};

exports._meta = {
  "version": 1
};
