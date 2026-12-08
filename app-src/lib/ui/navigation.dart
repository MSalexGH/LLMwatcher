import 'package:flutter/material.dart';

import 'compare_page.dart';
import 'detail_page.dart';

void openModel(BuildContext context, String id) {
  Navigator.of(context).push(MaterialPageRoute<void>(builder: (_) => DetailPage(modelId: id)));
}

void openCompare(BuildContext context, List<String> ids) {
  Navigator.of(context).push(MaterialPageRoute<void>(builder: (_) => ComparePage(initialIds: ids, standalone: true)));
}
