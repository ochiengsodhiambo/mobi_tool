
import React, { useEffect, useState } from 'react';

import {
  SafeAreaView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
  FlatList,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';

import AsyncStorage from '@react-native-async-storage/async-storage';

type ShoppingItem = {
  id: string;
  name: string;
  quantity: string;
  bought: boolean;
};

const STORAGE_KEY = '@shopping_items_v1';

export default function App() {
  const [items, setItems] = useState<ShoppingItem[]>([]);
  const [name, setName] = useState('');
  const [quantity, setQuantity] = useState('1');
  const [loaded, setLoaded] = useState(false);

  // Load previously saved items
  useEffect(() => {
    const loadItems = async () => {
      try {
        const raw = await AsyncStorage.getItem(STORAGE_KEY);

        if (raw) {
          setItems(JSON.parse(raw));
        }
      } catch (error) {
        console.error('Error loading items:', error);
      } finally {
        setLoaded(true);
      }
    };

    loadItems();
  }, []);

  // Save items whenever the list changes
  useEffect(() => {
    if (!loaded) return;

    const saveItems = async () => {
      try {
        await AsyncStorage.setItem(
          STORAGE_KEY,
          JSON.stringify(items)
        );
      } catch (error) {
        console.error('Error saving items:', error);
      }
    };

    saveItems();
  }, [items, loaded]);

  // Add a new shopping item
  const addItem = () => {
    const trimmed = name.trim();

    if (!trimmed) return;

    const next: ShoppingItem = {
      id: Date.now().toString(),
      name: trimmed,
      quantity: quantity.trim() || '1',
      bought: false,
    };

    setItems((prev) => [next, ...prev]);

    setName('');
    setQuantity('1');
  };

  // Mark an item as bought or not bought
  const toggleBought = (id: string) => {
    setItems((prev) =>
      prev.map((item) =>
        item.id === id
          ? { ...item, bought: !item.bought }
          : item
      )
    );
  };

  // Remove an item
  const removeItem = (id: string) => {
    setItems((prev) =>
      prev.filter((item) => item.id !== id)
    );
  };

  return (
    <SafeAreaView style={styles.container}>
      <KeyboardAvoidingView
        style={styles.inner}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <Text style={styles.title}>Shopping List</Text>

        <View style={styles.composer}>
          <TextInput
            style={[styles.input, styles.nameInput]}
            placeholder="Item (e.g. Milk)"
            value={name}
            onChangeText={setName}
            onSubmitEditing={addItem}
            returnKeyType="done"
          />

          <TextInput
            style={[styles.input, styles.qtyInput]}
            placeholder="Qty"
            value={quantity}
            onChangeText={setQuantity}
            keyboardType="numeric"
          />

          <TouchableOpacity
            style={styles.addBtn}
            onPress={addItem}
          >
            <Text style={styles.addBtnText}>Add</Text>
          </TouchableOpacity>
        </View>

        <FlatList
          data={items}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.list}
          ListEmptyComponent={
            <Text style={styles.empty}>
              No items yet. Add what you need above.
            </Text>
          }
          renderItem={({ item }) => (
            <View style={styles.row}>
              <TouchableOpacity
                style={styles.rowMain}
                onPress={() => toggleBought(item.id)}
              >
                <Text
                  style={[
                    styles.itemText,
                    item.bought && styles.bought,
                  ]}
                >
                  {item.name} × {item.quantity}
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                onPress={() => removeItem(item.id)}
              >
                <Text style={styles.deleteText}>
                  Remove
                </Text>
              </TouchableOpacity>
            </View>
          )}
        />
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#f8fafc',
  },

  inner: {
    flex: 1,
    padding: 16,
  },

  title: {
    fontSize: 28,
    fontWeight: '700',
    marginBottom: 12,
    color: '#0f172a',
  },

  composer: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 16,
  },

  input: {
    backgroundColor: '#fff',
    borderWidth: 1,
    borderColor: '#cbd5e1',
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 16,
  },

  nameInput: {
    flex: 1,
  },

  qtyInput: {
    width: 64,
    textAlign: 'center',
  },

  addBtn: {
    backgroundColor: '#0f172a',
    borderRadius: 8,
    justifyContent: 'center',
    paddingHorizontal: 16,
  },

  addBtnText: {
    color: '#fff',
    fontWeight: '600',
    fontSize: 16,
  },

  list: {
    gap: 8,
  },

  row: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#fff',
    padding: 14,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },

  rowMain: {
    flex: 1,
  },

  itemText: {
    fontSize: 16,
    color: '#0f172a',
  },

  bought: {
    textDecorationLine: 'line-through',
    color: '#94a3b8',
  },

  deleteText: {
    color: '#dc2626',
    fontWeight: '600',
    marginLeft: 12,
  },

  empty: {
    textAlign: 'center',
    color: '#64748b',
    marginTop: 32,
  },
});
